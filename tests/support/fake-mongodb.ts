// Minimal in-memory stand-in for src/lib/mongodb.ts, used only by the
// integration tests. Supports the subset of queries/updates our server code uses.
import { ObjectId } from 'mongodb';

type Doc = Record<string, any>;

function get(doc: Doc, path: string): any {
  return path.split('.').reduce((v: any, k) => (v == null ? undefined : v[k]), doc);
}
function eq(a: any, b: any): boolean {
  if (a instanceof ObjectId || b instanceof ObjectId) return String(a) === String(b);
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}
function matchValue(actual: any, cond: any): boolean {
  if (cond && typeof cond === 'object' && !(cond instanceof ObjectId) && !(cond instanceof Date) && !Array.isArray(cond)) {
    const keys = Object.keys(cond);
    if (keys.some((k) => k.startsWith('$'))) {
      return keys.every((op) => {
        const v = cond[op];
        switch (op) {
          case '$in': return v.some((x: any) => eq(actual, x));
          case '$exists': return v ? actual !== undefined : actual === undefined;
          case '$type': return v === 'number' ? typeof actual === 'number' : true;
          case '$gte': return actual >= v;
          case '$gt': return actual > v;
          default: throw new Error(`fake-mongodb: unsupported operator ${op}`);
        }
      });
    }
  }
  if (Array.isArray(actual) && !Array.isArray(cond)) return actual.some((x) => eq(x, cond));
  return eq(actual, cond);
}
function matches(doc: Doc, filter: Doc = {}): boolean {
  return Object.entries(filter).every(([k, cond]) => {
    if (k === '$or') return (cond as Doc[]).some((f) => matches(doc, f));
    return matchValue(get(doc, k), cond);
  });
}
function setPath(doc: Doc, path: string, value: any) {
  const parts = path.split('.');
  let cur = doc;
  for (const p of parts.slice(0, -1)) cur = cur[p] ??= {};
  cur[parts[parts.length - 1]] = value;
}
function applyUpdate(doc: Doc, update: Doc, inserting = false) {
  for (const [op, fields] of Object.entries(update)) {
    for (const [k, v] of Object.entries(fields as Doc)) {
      if (op === '$set') setPath(doc, k, v);
      else if (op === '$setOnInsert') { if (inserting) setPath(doc, k, v); }
      else if (op === '$inc') setPath(doc, k, (get(doc, k) || 0) + v);
      else if (op === '$push') {
        const arr = get(doc, k) || [];
        if (v && typeof v === 'object' && '$each' in v) arr.push(...v.$each); else arr.push(v);
        setPath(doc, k, arr);
      } else if (op === '$pull') {
        setPath(doc, k, (get(doc, k) || []).filter((x: Doc) => !matches(x, v as Doc)));
      } else throw new Error(`fake-mongodb: unsupported update ${op}`);
    }
  }
}
function clone<T>(d: T): T {
  if (d === null || typeof d !== 'object') return d;
  if (d instanceof ObjectId || d instanceof Date || Buffer.isBuffer(d) || ArrayBuffer.isView(d)) return d;
  if ((d as any)._bsontype) return d; // Binary and other BSON values
  if (Array.isArray(d)) return d.map(clone) as any;
  const out: any = {};
  for (const [k, v] of Object.entries(d as any)) out[k] = clone(v);
  return out;
}

class Cursor {
  constructor(private docs: Doc[]) {}
  sort(spec: Doc) {
    const [[k, dir]] = Object.entries(spec);
    this.docs.sort((a, b) => (get(a, k) > get(b, k) ? 1 : get(a, k) < get(b, k) ? -1 : 0) * (dir as number));
    return this;
  }
  skip(n: number) { this.docs = this.docs.slice(n); return this; }
  limit(n: number) { this.docs = this.docs.slice(0, n); return this; }
  project() { return this; }
  async toArray() { return this.docs.map(clone); }
}

export class FakeCollection {
  docs: Doc[] = [];
  async createIndex() { return 'ok'; }
  find(filter: Doc = {}) { return new Cursor(this.docs.filter((d) => matches(d, filter))); }
  async findOne(filter: Doc = {}) { const d = this.docs.find((x) => matches(x, filter)); return d ? clone(d) : null; }
  async countDocuments(filter: Doc = {}) { return this.docs.filter((d) => matches(d, filter)).length; }
  async insertOne(doc: Doc) {
    const d = { ...doc, _id: doc._id ?? new ObjectId() };
    this.docs.push(d);
    doc._id = d._id;
    return { insertedId: d._id, acknowledged: true };
  }
  async updateOne(filter: Doc, update: Doc, opts: Doc = {}) {
    const d = this.docs.find((x) => matches(x, filter));
    if (!d) {
      if (opts.upsert) { const n: Doc = { _id: new ObjectId() }; applyUpdate(n, update, true); this.docs.push(n); return { matchedCount: 0, modifiedCount: 0, upsertedId: n._id }; }
      return { matchedCount: 0, modifiedCount: 0 };
    }
    applyUpdate(d, update);
    return { matchedCount: 1, modifiedCount: 1 };
  }
  async updateMany(filter: Doc, update: Doc) {
    const ds = this.docs.filter((x) => matches(x, filter));
    ds.forEach((d) => applyUpdate(d, update));
    return { matchedCount: ds.length, modifiedCount: ds.length };
  }
  async findOneAndUpdate(filter: Doc, update: Doc, opts: Doc = {}) {
    const d = this.docs.find((x) => matches(x, filter));
    if (!d) return null;
    const before = clone(d);
    applyUpdate(d, update);
    return opts.returnDocument === 'after' ? clone(d) : before;
  }
  async deleteOne(filter: Doc) { const i = this.docs.findIndex((x) => matches(x, filter)); if (i >= 0) this.docs.splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; }
}

const collections = new Map<string, FakeCollection>();
export const fakeDb = {
  collection(name: string) {
    if (!collections.has(name)) collections.set(name, new FakeCollection());
    return collections.get(name)!;
  },
};
export function resetFakeDb() { collections.clear(); }
export async function getDb() { return fakeDb as any; }
