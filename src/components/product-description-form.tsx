"use client";
import { compressImage } from '@/lib/image-compress';

import { useState, useRef, useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, Loader2, Sparkles, Save, Info, BadgeCheck, X, Languages } from "lucide-react";
import Image from "next/image";
import { useRouter } from 'next/navigation';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { generateProductDescriptionAction, saveProductAction } from "@/lib/actions";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useUser } from "@/auth";
import { PRODUCT_CATEGORIES, normalizeCategory } from "@/lib/categories";
import { parseVideoUrl, type CraftDetails } from "@/lib/craft";
import { VoiceListing, type VoiceListingResult } from "@/components/voice-listing";

const formSchema = z.object({
  productName: z.string().min(3, "Product name must be at least 3 characters."),
  artisanCulture: z.string().min(3, "Cultural context is required."),
  craftTechniques: z.string().min(3, "Please describe the techniques used."),
  productMaterials: z.string().min(3, "Please list the materials."),
  productDimensions: z.string().min(2, "Dimensions are required."),
  productRegion: z.string().min(2, "Region is required."),
  productImage: z.any().refine(file => file instanceof File || typeof file === 'string', "Product image is required."),
  price: z.coerce.number().min(1, "Price must be greater than 0"),
  stock: z.coerce.number().int("Stock must be a whole number.").min(0, "Stock cannot be negative."),
  category: z.enum(PRODUCT_CATEGORIES),
  status: z.enum(['Active', 'Draft', 'Archived']),
});

type FormValues = z.infer<typeof formSchema>;

interface ProductDescriptionFormProps {
  product?: {
    id: string;
    name: string;
    description: string;
    price: number;
    stock: number;
    status: string;
    image: string;
    category?: string;
    artisanId: string;
    artisanName: string;
    nameHi?: string;
    descriptionHi?: string;
    craft?: Partial<CraftDetails>;
    makingVideoUrl?: string;
    processPhotos?: string[];
  } | null;
}

const MAX_PROCESS_PHOTOS = 3;

export function ProductDescriptionForm({ product }: ProductDescriptionFormProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [generatedDescription, setGeneratedDescription] = useState(product?.description || "");
  const [imagePreview, setImagePreview] = useState<string | null>(product?.image || null);
  const [nameHi, setNameHi] = useState(product?.nameHi || "");
  const [descriptionHi, setDescriptionHi] = useState(product?.descriptionHi || "");
  const [videoUrl, setVideoUrl] = useState(product?.makingVideoUrl || "");
  const [processPhotos, setProcessPhotos] = useState<string[]>(product?.processPhotos || []);
  const { toast } = useToast();
  const router = useRouter();
  const { user } = useUser();

  const isEditMode = !!product;

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      productName: product?.name || "",
      artisanCulture: product?.craft?.heritage || "",
      craftTechniques: product?.craft?.technique || "",
      productMaterials: product?.craft?.materials || "",
      productDimensions: product?.craft?.dimensions || "",
      productRegion: product?.craft?.origin || "",
      price: product?.price || 0,
      // Most handmade pieces are one-of-a-kind; 0 means sold out
      stock: typeof product?.stock === 'number' ? product.stock : 1,
      category: normalizeCategory(product?.category),
      productImage: product?.image || undefined,
      status: (product?.status as any) || 'Active',
    },
  });

  useEffect(() => {
    if (product) {
      setGeneratedDescription(product.description);
      setImagePreview(product.image);
      setNameHi(product.nameHi || "");
      setDescriptionHi(product.descriptionHi || "");
      setVideoUrl(product.makingVideoUrl || "");
      setProcessPhotos(product.processPhotos || []);
    }
  }, [product]);

  // Voice listing: pre-fill everything the artisan said; they review before saving
  const applyVoiceListing = (r: VoiceListingResult) => {
    const opts = { shouldValidate: true, shouldDirty: true } as const;
    if (r.nameEn) form.setValue("productName", r.nameEn, opts);
    if (r.craft.heritage) form.setValue("artisanCulture", r.craft.heritage, opts);
    if (r.craft.technique) form.setValue("craftTechniques", r.craft.technique, opts);
    if (r.craft.materials) form.setValue("productMaterials", r.craft.materials, opts);
    if (r.craft.dimensions) form.setValue("productDimensions", r.craft.dimensions, opts);
    if (r.craft.origin) form.setValue("productRegion", r.craft.origin, opts);
    if (r.price > 0) form.setValue("price", r.price, opts);
    form.setValue("category", normalizeCategory(r.category), opts);
    if (r.descriptionEn) setGeneratedDescription(r.descriptionEn);
    if (r.nameHi) setNameHi(r.nameHi);
    if (r.descriptionHi) setDescriptionHi(r.descriptionHi);
  };

  const handleProcessPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    const room = MAX_PROCESS_PHOTOS - processPhotos.length;
    if (room <= 0) return;
    try {
      const compressed = await Promise.all(files.slice(0, room).map((f) => compressImage(f, { maxSize: 1000, quality: 0.78 })));
      setProcessPhotos((prev) => [...prev, ...compressed].slice(0, MAX_PROCESS_PHOTOS));
    } catch (e: any) {
      toast({ variant: "destructive", title: "Image Error", description: e?.message || "Could not read that image." });
    }
  };

  const handleImageChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      // Downscale + re-encode in the browser: a multi-MB phone photo becomes
      // ~100–300 KB, which keeps the catalogue fast on mobile data
      const dataUrl = await compressImage(file, { maxSize: 1200, quality: 0.82 });
      form.setValue("productImage", file);
      setImagePreview(dataUrl);
    } catch (e: any) {
      toast({ variant: "destructive", title: "Image Error", description: e?.message || "Could not read that image." });
    }
  };

  async function onGenerate(data: FormValues) {
    setIsGenerating(true);
    setGeneratedDescription("");

    if (!imagePreview) {
      toast({
        variant: "destructive",
        title: "Image Error",
        description: "Please upload an image before generating a description.",
      });
      setIsGenerating(false);
      return;
    }

    try {
      const result = await generateProductDescriptionAction({
        productName: data.productName,
        artisanCulture: data.artisanCulture,
        craftTechniques: data.craftTechniques,
        productMaterials: data.productMaterials,
        productDimensions: data.productDimensions,
        productRegion: data.productRegion,
        productImageUri: imagePreview,
      });
      if (result.error) {
        throw new Error(result.error);
      }
      const description = result.productDescription ?? "";
      setGeneratedDescription(description);
      toast({
        title: "Success!",
        description: "Your new product description is ready.",
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Generation Failed",
        description: "Could not generate product description. Please try again.",
      });
    } finally {
      setIsGenerating(false);
    }
  }

  const handleSaveProduct = async () => {
    const isValid = await form.trigger();
    if (!isValid) {
      toast({
        variant: "destructive",
        title: "Missing Fields",
        description: "Please fill out all required fields before saving.",
      });
      return;
    }

    const data = form.getValues();

    const description = (generatedDescription || product?.description || '').trim();
    if (description.length < 10) {
      toast({
        variant: "destructive",
        title: "Description Required",
        description: "Please write a product description (at least 10 characters) or use AI to generate one.",
      });
      return;
    }

    if (!imagePreview) {
      toast({
        variant: "destructive",
        title: "Image Missing",
        description: "Please upload an image for the product.",
      });
      return;
    }

    const video = videoUrl.trim();
    if (video && !parseVideoUrl(video)) {
      toast({
        variant: "destructive",
        title: "Video link not supported",
        description: "Paste a YouTube or Instagram link to your making-of video, or leave it empty.",
      });
      return;
    }

    setIsSaving(true);

    try {
      const token = localStorage.getItem('token');
      const meRes = await fetch('/api/auth/me', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const meJson = await meRes.json();
      const profile = meJson.user;

      const result = await saveProductAction({
        name: data.productName,
        description,
        price: data.price,
        stock: data.stock,
        status: data.status,
        image: imagePreview,
        artisanId: profile?.id || user?.id || '',
        artisanName: profile?.name || user?.name || 'Unknown Artisan',
        // Category must be one of the Explore filters, otherwise buyers can't find it
        category: data.category,
        nameHi: nameHi.trim(),
        descriptionHi: descriptionHi.trim(),
        // Saved as "How it's made" and copied onto every Kala Passport
        craft: {
          heritage: data.artisanCulture,
          technique: data.craftTechniques,
          materials: data.productMaterials,
          dimensions: data.productDimensions,
          origin: data.productRegion,
        },
        makingVideoUrl: video,
        processPhotos,
        ...(() => {
          const tags = [data.craftTechniques, data.productRegion, data.productMaterials].map((t) => t.trim()).filter(Boolean);
          // When editing without re-entering details, keep the existing tags
          return tags.length > 0 ? { tags } : {};
        })(),
        isEditing: isEditMode,
        productId: product?.id,
        authToken: token || undefined,
      });

      if (result.error) {
        throw new Error(result.error);
      }

      toast({
        title: `Product ${isEditMode ? 'Updated' : 'Saved'}!`,
        description: `"${data.productName}" has been successfully ${isEditMode ? 'updated' : 'added'}.`,
      });

      router.push('/dashboard/products');
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Save Failed",
        description: error?.message || "An unexpected error occurred while saving.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onGenerate)} className="grid gap-4 md:grid-cols-2 lg:gap-8">
        <VoiceListing image={imagePreview} onResult={applyVoiceListing} />
        <div className="grid auto-rows-max items-start gap-4 lg:gap-8">
          <Card>
            <CardHeader>
              <CardTitle>Product Details</CardTitle>
              <CardDescription>Tell us about your creation.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <FormField control={form.control} name="productName" render={({ field }) => (
                <FormItem>
                  <FormLabel>Product Name</FormLabel>
                  <FormControl><Input placeholder="e.g., Hand-Painted Madhubani Painting" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="artisanCulture" render={({ field }) => (
                <FormItem>
                  <FormLabel>Cultural Heritage</FormLabel>
                  <FormControl><Input placeholder="e.g., Mithila region of Bihar" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="craftTechniques" render={({ field }) => (
                <FormItem>
                  <FormLabel>Craft Techniques</FormLabel>
                  <FormControl><Textarea placeholder="e.g., Natural dyes, intricate line work..." {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="productMaterials" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Materials</FormLabel>
                    <FormControl><Input placeholder="e.g., Canvas, Natural Dyes" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="productDimensions" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dimensions</FormLabel>
                    <FormControl><Input placeholder="e.g., 24x36 inches" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="price" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Price (INR)</FormLabel>
                    <FormControl><Input type="number" placeholder="e.g., 4500" {...field} onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="stock" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Pieces available</FormLabel>
                    <FormControl><Input type="number" min={0} step={1} {...field} onChange={(e) => field.onChange(parseInt(e.target.value) || 0)} /></FormControl>
                    <p className="text-xs text-muted-foreground">Goes down automatically with each order. 0 = sold out.</p>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <Alert>
                <Info className="h-4 w-4" />
                <AlertTitle>Heads Up!</AlertTitle>
                <AlertDescription>
                  कलाConnect applies a 2.5% transaction fee on the final sale price. Please price your items accordingly.
                </AlertDescription>
              </Alert>
              <FormField control={form.control} name="productRegion" render={({ field }) => (
                <FormItem>
                  <FormLabel>Region of Origin</FormLabel>
                  <FormControl><Input placeholder="e.g., Bihar, India" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="category" render={({ field }) => (
                <FormItem>
                  <FormLabel>Category</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a category" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {PRODUCT_CATEGORIES.map((c) => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="status" render={({ field }) => (
                <FormItem>
                  <FormLabel>Status</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select product status" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="Active">Active (Published)</SelectItem>
                      <SelectItem value="Draft">Draft (Hidden)</SelectItem>
                      <SelectItem value="Archived">Archived</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
            </CardContent>
          </Card>
        </div>
        <div className="grid auto-rows-max items-start gap-4 lg:gap-8">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Product Image</CardTitle>
              <CardDescription>A good picture is worth a thousand words.</CardDescription>
            </CardHeader>
            <CardContent>
              <FormField control={form.control} name="productImage" render={() => (
                <FormItem>
                  <FormControl>
                    <div className="grid gap-2">
                      <label htmlFor="product-image-upload" className="cursor-pointer">
                        <Image
                          alt="Product image"
                          className="aspect-square w-full rounded-md object-cover border-2 border-dashed"
                          height="300"
                          src={imagePreview || "https://placehold.co/300x300/e5e5e5/a3a3a3/png?text=Upload+Image"}
                          width="300"
                        />
                      </label>
                      <div className="flex items-center gap-2">
                        <input id="product-image-upload" type="file" className="sr-only" onChange={handleImageChange} accept="image/*" />
                        <Button type="button" variant="outline" size="sm" onClick={() => document.getElementById('product-image-upload')?.click()}>
                          <Upload className="h-4 w-4 mr-2" />
                          Upload Image
                        </Button>
                      </div>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Product Description</CardTitle>
              <CardDescription>Write your own product story, or use AI to generate one and edit it before saving.</CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea
                placeholder="Describe your artwork — materials, technique, cultural significance, and what makes it special..."
                value={generatedDescription}
                onChange={(e) => setGeneratedDescription(e.target.value)}
                rows={10}
                className="min-h-[200px]"
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Languages className="h-5 w-5 text-primary" /> हिंदी में (Hindi listing)</CardTitle>
              <CardDescription>Optional. Buyers can switch the product page to Hindi. Filled automatically when you list by voice.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              <div className="grid gap-1.5">
                <label htmlFor="name-hi" className="text-sm font-medium">उत्पाद का नाम</label>
                <Input id="name-hi" lang="hi" value={nameHi} maxLength={150} onChange={(e) => setNameHi(e.target.value)} placeholder="जैसे: हाथ से बनी मधुबनी पेंटिंग" />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="desc-hi" className="text-sm font-medium">विवरण</label>
                <Textarea id="desc-hi" lang="hi" value={descriptionHi} maxLength={5000} rows={6} onChange={(e) => setDescriptionHi(e.target.value)} placeholder="इस कलाकृति के बारे में लिखें…" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><BadgeCheck className="h-5 w-5 text-primary" /> How it&apos;s made (Kala Passport)</CardTitle>
              <CardDescription>
                Every piece you sell gets a Kala Passport card with a QR code. Buyers scan it to see these photos and your video — proof that it&apos;s really handmade by you.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="grid gap-2">
                <p className="text-sm font-medium">Making-of photos <span className="text-muted-foreground font-normal">(up to {MAX_PROCESS_PHOTOS})</span></p>
                <div className="grid grid-cols-3 gap-2">
                  {processPhotos.map((src, i) => (
                    <div key={src.slice(-32) + i} className="relative aspect-square rounded-md overflow-hidden border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={`Making-of step ${i + 1}`} className="h-full w-full object-cover" />
                      <button type="button" onClick={() => setProcessPhotos((p) => p.filter((_, j) => j !== i))} className="absolute top-1 right-1 rounded-full bg-background/90 p-1 shadow" aria-label={`Remove photo ${i + 1}`}>
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {processPhotos.length < MAX_PROCESS_PHOTOS && (
                    <label className="aspect-square rounded-md border-2 border-dashed flex flex-col items-center justify-center gap-1 text-xs text-muted-foreground cursor-pointer hover:bg-muted">
                      <Upload className="h-4 w-4" /> Add photo
                      <input type="file" accept="image/*" multiple className="sr-only" onChange={handleProcessPhoto} />
                    </label>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">Show your hands at work: sketching, painting, weaving, firing…</p>
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="making-video" className="text-sm font-medium">Making-of video link <span className="text-muted-foreground font-normal">(optional)</span></label>
                <Input id="making-video" type="url" inputMode="url" value={videoUrl} maxLength={300} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://youtube.com/shorts/… or https://instagram.com/reel/…" />
                {videoUrl.trim() && !parseVideoUrl(videoUrl) && <p className="text-xs text-destructive">Only YouTube and Instagram links are supported.</p>}
              </div>
            </CardContent>
          </Card>
          <div className="flex items-center justify-end gap-2">
            <Button type="submit" size="lg" disabled={isGenerating || isSaving} className="w-full sm:w-auto">
              {isGenerating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-4 w-4" />
                  Generate Description
                </>
              )}
            </Button>
            <Button variant="default" type="button" size="lg" className="w-full sm:w-auto bg-green-600 hover:bg-green-700" onClick={handleSaveProduct} disabled={isSaving || isGenerating}>
              {isSaving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving...</> : <><Save className="mr-2 h-4 w-4" />Save Product</>}
            </Button>
          </div>
        </div>
      </form>
    </Form>
  );
}
