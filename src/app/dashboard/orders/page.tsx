'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ListOrdered, Package, Truck, CheckCircle, Clock, XCircle, Loader2, Eye, XCircleIcon, BadgeCheck, Gift } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { useUser } from '@/auth';
import { ProductThumb } from '@/components/product-thumb';
import { useToast } from '@/hooks/use-toast';
import { allowedNextStatuses } from '@/lib/order-rules';

type OrderItem = {
  productName: string;
  artisanName: string;
  image: string;
  price: number;
};

type StatusHistory = {
  status: string;
  timestamp: string;
  updatedBy: string;
  updatedByRole: string;
  note?: string;
};

type Order = {
  id: string;
  orderId?: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  items: OrderItem[];
  total: number;
  status: string;
  trackingNumber?: string;
  shipping?: { name: string; address: string; city: string; pincode: string };
  statusHistory?: StatusHistory[];
  gift?: { isGift: boolean; recipientName?: string; message?: string; hidePrices?: boolean } | null;
  createdAt: string;
};

const statusConfig: Record<string, { icon: any; color: string; progress: number }> = {
  Processing: { icon: Package, color: 'bg-yellow-500', progress: 15 },
  Confirmed: { icon: CheckCircle, color: 'bg-primary', progress: 35 },
  Shipped: { icon: Truck, color: 'bg-neel', progress: 65 },
  Delivered: { icon: CheckCircle, color: 'bg-green-500', progress: 100 },
  Cancelled: { icon: XCircle, color: 'bg-red-500', progress: 0 },
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const router = useRouter();
  const { user } = useUser();
  const { toast } = useToast();
  const [cancelling, setCancelling] = useState(false);
  const isArtisan = user?.role === 'artisan';
  const role = user?.role;

  const fetchOrders = useCallback(async () => {
    const token = localStorage.getItem('token');
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    try {
      const res = await fetch('/api/db/orders', { headers });
      if (res.status === 401) {
        if (token) localStorage.removeItem('token');
        localStorage.removeItem('isLoggedIn');
        window.dispatchEvent(new Event('auth-change'));
        router.push('/login');
        return;
      }
      const json = await res.json();
      if (json.error && token) {
        localStorage.removeItem('token');
        localStorage.removeItem('isLoggedIn');
        window.dispatchEvent(new Event('auth-change'));
      }
      setOrders(json.data || []);
    } catch (e) {
      console.error('Failed to load orders', e);
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  // Re-fetch when the account switches between buyer and artisan — the API
  // returns different orders for each role
  useEffect(() => {
    if (!role) return;
    setIsLoading(true);
    setSelectedOrder(null);
    fetchOrders();
    window.addEventListener('ordersUpdated', fetchOrders);
    return () => window.removeEventListener('ordersUpdated', fetchOrders);
  }, [fetchOrders, role]);

  const cancelOrder = async (order: Order) => {
    if (!window.confirm('Cancel this order?')) return;
    setCancelling(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/db/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ status: 'Cancelled', note: 'Cancelled by buyer' }),
      });
      const json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || 'Could not cancel the order.');
      toast({ title: 'Order cancelled' });
      setSelectedOrder(null);
      fetchOrders();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Cancel failed', description: e?.message });
    } finally {
      setCancelling(false);
    }
  };

  if (isLoading) {
    return (
      <div className="grid flex-1 auto-rows-max gap-4">
        <div className="flex items-center">
          <h1 className="text-lg font-semibold md:text-2xl font-headline flex items-center gap-2"><ListOrdered /> My Orders</h1>
        </div>
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  return (
    <div className="grid flex-1 auto-rows-max gap-4">
      <div className="flex items-center">
        <h1 className="text-lg font-semibold md:text-2xl font-headline flex items-center gap-2"><ListOrdered /> {isArtisan ? 'Orders for My Products' : 'My Orders'}</h1>
      </div>

      {orders.length > 0 ? (
        orders.map(order => {
          const cfg = statusConfig[order.status] || statusConfig.Processing;
          return (
            <Card key={order.id}>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="font-headline text-base md:text-lg">Order {order.orderId || order.id?.slice(-8) || 'N/A'}</CardTitle>
                  <CardDescription>
                    {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : 'N/A'} · Total: ₹{order.total}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={order.status === 'Delivered' ? 'default' : order.status === 'Cancelled' ? 'destructive' : 'secondary'}>
                    {order.status}
                  </Badge>
                  {['Confirmed', 'Shipped', 'Delivered'].includes(order.status) && (
                    <Button asChild variant="outline" size="sm" title="Kala Passport: authenticity card for each piece">
                      <Link href={`/orders/${order.id}/passport`}><BadgeCheck className="h-4 w-4 mr-1" /> Passport</Link>
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => setSelectedOrder(order)}>
                    <Eye className="h-4 w-4 mr-1" /> Track
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="text-sm font-medium mb-2">Items</p>
                  <div className="flex space-x-4 overflow-x-auto pb-2">
                    {order.items?.map((item, i) => (
                      <div key={i} className="flex flex-col items-center gap-2 flex-shrink-0">
                        <ProductThumb src={item.image} alt={item.productName} width={64} height={64} className="h-16 w-16 rounded-md object-cover" />
                        <span className="text-xs text-center w-20 truncate">{item.productName}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-sm font-medium mb-2">Order Status</p>
                  <div className="relative h-2 rounded-full bg-muted">
                    <div
                      className={`absolute h-2 rounded-full ${cfg.color} transition-all duration-500`}
                      style={{ width: `${cfg.progress}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 mt-2 text-xs text-muted-foreground">
                    <span>Processing</span>
                    <span className="sm:text-center">Confirmed</span>
                    <span className="sm:text-center">Shipped</span>
                    <span className="sm:text-right">Delivered</span>
                  </div>
                </div>
                {order.gift?.isGift && (
                  <div className="flex gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm">
                    <Gift className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium">Gift order{order.gift.recipientName ? ` for ${order.gift.recipientName}` : ''}</p>
                      {order.gift.message && <p className="text-muted-foreground whitespace-pre-line">“{order.gift.message}”</p>}
                      {isArtisan && <p className="text-xs text-muted-foreground mt-1">Please don&apos;t put a price or bill inside the parcel. The gift message is printed on the Kala Passport card.</p>}
                    </div>
                  </div>
                )}
                {order.trackingNumber && (
                  <p className="text-sm text-muted-foreground">Tracking: <span className="font-mono font-medium text-foreground">{order.trackingNumber}</span></p>
                )}
              </CardContent>
            </Card>
          );
        })
      ) : (
        <Card>
          <CardContent className="p-12 text-center">
            <ListOrdered className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-20" />
            {isArtisan ? (
              <>
                <p className="text-lg text-muted-foreground">No orders for your artworks yet.</p>
                <p className="text-sm text-muted-foreground mt-1">When a buyer places an order, it will appear here so you can update the status.</p>
                <Button asChild className="mt-4">
                  <a href="/dashboard/products">View My Products</a>
                </Button>
              </>
            ) : (
              <>
                <p className="text-lg text-muted-foreground">You haven&apos;t placed any orders yet.</p>
                <Button asChild className="mt-4">
                  <a href="/explore">Start Shopping</a>
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Order Tracking Dialog */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setSelectedOrder(null)} role="dialog" aria-modal="true" aria-label="Order Tracking">
          <div className="bg-background rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold font-headline">Track Order {selectedOrder.orderId || selectedOrder.id?.slice(-8)}</h3>
              <Button variant="ghost" size="icon" onClick={() => setSelectedOrder(null)} aria-label="Close"><XCircleIcon className="h-5 w-5" /></Button>
            </div>

            <div>
              <p className="text-sm font-medium mb-2">Order Progress</p>
              <div className="relative h-2 rounded-full bg-muted">
                <div
                  className={`absolute h-2 rounded-full ${(statusConfig[selectedOrder.status] || statusConfig.Processing).color} transition-all duration-500`}
                  style={{ width: `${(statusConfig[selectedOrder.status] || statusConfig.Processing).progress}%` }}
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 mt-2 text-xs text-muted-foreground">
                <span>Processing</span>
                <span className="sm:text-center">Confirmed</span>
                <span className="sm:text-center">Shipped</span>
                <span className="sm:text-right">Delivered</span>
              </div>
            </div>

            {selectedOrder.trackingNumber && (
              <div className="p-3 bg-muted rounded-lg">
                <p className="text-sm text-muted-foreground">Tracking Number</p>
                <p className="font-mono font-medium">{selectedOrder.trackingNumber}</p>
              </div>
            )}

            <div>
              <p className="text-sm font-medium mb-2">Status History</p>
              <div className="space-y-3">
                {selectedOrder.statusHistory?.map((s, i) => (
                  <div key={i} className="flex gap-3 text-sm">
                    <div className="w-2 h-2 rounded-full bg-primary mt-2 shrink-0" />
                    <div>
                      <p className="font-medium">{s.status}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(s.timestamp).toLocaleString()}
                        {s.note && ` — ${s.note}`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {selectedOrder.shipping && (
              <div className="p-3 bg-muted rounded-lg">
                <p className="text-sm text-muted-foreground mb-1">Shipping To</p>
                <p className="text-sm">{selectedOrder.shipping.name}, {selectedOrder.shipping.address}, {selectedOrder.shipping.city} - {selectedOrder.shipping.pincode}</p>
              </div>
            )}

            <div>
              <p className="text-sm font-medium mb-2">Items</p>
              <div className="space-y-2">
                {selectedOrder.items?.map((item, i) => (
                  <div key={i} className="flex items-center gap-3 bg-muted/50 rounded-lg p-2">
                    <ProductThumb src={item.image} alt={item.productName} width={40} height={40} className="rounded object-cover" />
                    <div className="flex-1">
                      <p className="text-sm font-medium">{item.productName}</p>
                      <p className="text-xs text-muted-foreground">by {item.artisanName}</p>
                    </div>
                    <p className="text-sm font-medium">₹{item.price}</p>
                  </div>
                ))}
              </div>
            </div>

            {!isArtisan && allowedNextStatuses(selectedOrder.status, 'buyer').includes('Cancelled') && (
              <Button variant="destructive" className="w-full" disabled={cancelling} onClick={() => cancelOrder(selectedOrder)}>
                {cancelling ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                Cancel Order
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
