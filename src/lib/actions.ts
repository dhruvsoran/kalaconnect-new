"use server";

import { cookies } from 'next/headers';
import { generateProductDescription, GenerateProductDescriptionInput } from "@/ai/flows/generate-product-descriptions";
import { createMarketingContent, CreateMarketingContentInput } from "@/ai/flows/create-marketing-content";
import { getChatbotAssistance, GetChatbotAssistanceInput } from "@/ai/flows/get-chatbot-assistance";
import { 
  addProduct, 
  deleteProduct as deleteProductDb, 
  Product, 
  updateProduct, 
  getUserProfileByUserId,
  createOrUpdateUserProfile,
  UserProfile,
  getArtisanStats,
  getArtisanOrders,
  getAllOrders,
  getProducts,
  updateOrderStatus,
  getOrderById
} from "@/lib/db";
import { revalidatePath } from "next/cache";
import { getUserFromToken } from "@/lib/auth-server";
import { buildProductFields } from "@/lib/product-validation";
import { IMAGE_ROUTE_PREFIX, isDataUri } from "@/lib/product-images";
import { changeOrderStatus } from "@/lib/orders-server";
import { notifyUrlUpdate, notifyUrlRemoval } from "@/lib/indexnow";
import { syncProcessPhotos } from "@/lib/media";
import type { CraftDetails } from "@/lib/craft";

type GenerateProductDescriptionActionInput = {
  productImageUri: string;
  productName: string;
  artisanCulture: string;
  craftTechniques: string;
  productMaterials: string;
  productDimensions: string;
  productRegion: string;
};

async function getCurrentUser(authToken?: string): Promise<{ userId: string; role: string; name: string; email: string } | null> {
  try {
    let token = authToken;
    if (!token) {
      const cookieStore = await cookies();
      token = cookieStore.get('auth_token')?.value;
    }
    const user = await getUserFromToken(token);
    if (!user) return null;
    return {
      userId: user._id.toString(),
      role: user.role || 'buyer',
      name: user.name || 'User',
      email: user.email,
    };
  } catch {
    return null;
  }
}

// Simple per-user throttle for AI endpoints (10 calls / 5 minutes)
const aiThrottle = new Map<string, { count: number; resetAt: number }>();
function checkAiThrottle(userKey: string, max = 10): boolean {
  const now = Date.now();
  if (aiThrottle.size > 5000) {
    for (const [k, v] of aiThrottle) if (now > v.resetAt) aiThrottle.delete(k);
  }
  const entry = aiThrottle.get(userKey);
  if (!entry || now > entry.resetAt) {
    aiThrottle.set(userKey, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  if (entry.count >= max) return false;
  entry.count++;
  return true;
}

export async function generateProductDescriptionAction(input: GenerateProductDescriptionActionInput) {
    const user = await getCurrentUser();
    if (!user || (user.role !== 'artisan' && user.role !== 'admin')) {
        return { error: "Authentication required." };
    }
    if (!checkAiThrottle(user.userId)) {
        return { error: "AI limit reached. Please try again in a few minutes." };
    }
    try {
        let productImageUri = typeof input?.productImageUri === 'string' ? input.productImageUri : '';
        // Editing an existing product: the form holds our image URL, not the bytes
        if (productImageUri.startsWith(IMAGE_ROUTE_PREFIX)) {
            const id = decodeURIComponent(productImageUri.slice(IMAGE_ROUTE_PREFIX.length).split('?')[0]);
            const existing = await getProductByIdForAction(id);
            if (!existing || (user.role !== 'admin' && existing.artisanId !== user.userId)) {
                return { error: "Product not found." };
            }
            productImageUri = existing.image || '';
        }
        if (!isDataUri(productImageUri) && !productImageUri.startsWith('https://')) {
            return { error: "Please upload an image first." };
        }
        if (productImageUri.length > 2.5 * 1024 * 1024) {
            return { error: "Image is too large (max 1.5 MB)." };
        }
        const clip = (v: unknown, n = 300) => (typeof v === 'string' ? v.slice(0, n) : '');
        const result = await generateProductDescription({
            productImageUri,
            productName: clip(input.productName, 150),
            artisanCulture: clip(input.artisanCulture),
            craftTechniques: clip(input.craftTechniques),
            productMaterials: clip(input.productMaterials),
            productDimensions: clip(input.productDimensions),
            productRegion: clip(input.productRegion),
        });
        return { productDescription: result.productDescription };
    } catch (error) {
        console.error("Error in generateProductDescriptionAction:", error);
        return { error: "Failed to generate description. Please check the server logs." };
    }
}

export async function createMarketingContentAction(input: CreateMarketingContentInput) {
    const user = await getCurrentUser();
    if (!user || (user.role !== 'artisan' && user.role !== 'admin')) {
        return { error: "Authentication required." };
    }
    if (!checkAiThrottle(user.userId)) {
        return { error: "AI limit reached. Please try again in a few minutes." };
    }
    try {
        const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
        const result = await createMarketingContent({
            productName: clip(input?.productName, 150),
            productDescription: clip(input?.productDescription, 5000),
            artisanName: clip(input?.artisanName, 100),
            cultureHeritage: clip(input?.cultureHeritage, 1000),
            targetAudience: clip(input?.targetAudience, 500),
        });
        return { socialMediaPost: result.socialMediaPost, emailCampaign: result.emailCampaign };
    } catch (error) {
        console.error("Error in createMarketingContentAction:", error);
        return { error: "Failed to generate marketing content. Please check the server logs." };
    }
}

export async function getChatbotAssistanceAction(input: GetChatbotAssistanceInput) {
    const user = await getCurrentUser();
    if (!user) {
        return { error: "Authentication required." };
    }
    if (!checkAiThrottle(user.userId)) {
        return { error: "AI limit reached. Please try again in a few minutes." };
    }
    try {
        const query = typeof input?.query === 'string' ? input.query.slice(0, 2000) : '';
        if (!query.trim()) return { error: "Please type a question." };
        const result = await getChatbotAssistance({ query });
        return { response: result.response };
    } catch (error) {
        console.error("Error in getChatbotAssistanceAction:", error);
        return { error: "Sorry, I am having trouble connecting. Please try again later." };
    }
}

export async function saveProductAction(productData: {
    name: string;
    description: string;
    price: number;
    stock: number;
    image: string;
    category?: string;
    tags?: string[];
    status: Product['status'];
    artisanId: string;
    artisanName: string;
    nameHi?: string;
    descriptionHi?: string;
    craft?: CraftDetails;
    makingVideoUrl?: string;
    processPhotos?: string[];
    isEditing: boolean;
    productId?: string;
    authToken?: string;
}) {
    try {
        const { isEditing, productId, artisanId, authToken } = productData || ({} as any);
        const user = await getCurrentUser(authToken);
        if (!user) {
            return { error: "Authentication required." };
        }
        if (user.role !== 'artisan' && user.role !== 'admin') {
            return { error: "Only artisans can sell products." };
        }

        // Whitelist + validate everything the client sent (types, sizes, image)
        const built = buildProductFields(productData, { partial: false });
        if (!built.ok) {
            // On edit an unchanged image is fine; retry as a partial update
            if (!(isEditing && productId)) return { error: built.error };
        }

        if (isEditing && productId) {
            const existingProduct = await getProductByIdForAction(productId);
            if (!existingProduct || (user.role !== 'admin' && existingProduct.artisanId !== user.userId)) {
                return { error: "You can only edit your own products." };
            }
            const partial = buildProductFields(productData, { partial: true });
            if (!partial.ok) return { error: partial.error };
            if (productData.processPhotos !== undefined) {
                const photos = await syncProcessPhotos({ productId, ownerId: existingProduct.artisanId, photos: productData.processPhotos });
                if (!photos.ok) return { error: photos.error };
                partial.fields.processPhotos = photos.urls;
            }
            await updateProduct(productId, partial.fields as Partial<Product>);
            await notifyUrlUpdate([`https://www.kalaconnect.me/product/${productId}`]);
        } else {
            if (!built.ok) return { error: built.error };
            if (user.role !== 'admin' && artisanId && artisanId !== user.userId) {
                return { error: "You can only create products for your own account." };
            }
            // Admins may create on behalf of an artisan; everyone else owns what they create
            const ownerId = user.role === 'admin' && typeof artisanId === 'string' && artisanId ? artisanId : user.userId;
            const productToAdd = {
              ...built.fields,
              artisanId: ownerId,
              artisanName: user.role === 'admin' && typeof productData.artisanName === 'string' && productData.artisanName
                ? productData.artisanName.slice(0, 100)
                : user.name,
            } as Omit<Product, '_id' | 'createdAt' | 'updatedAt'>;
            const savedProduct = await addProduct(productToAdd);
            if (Array.isArray(productData.processPhotos) && productData.processPhotos.length > 0 && savedProduct._id) {
                const photos = await syncProcessPhotos({ productId: String(savedProduct._id), ownerId: ownerId, photos: productData.processPhotos });
                if (!photos.ok) {
                    // Keep the product, tell the artisan which part failed
                    return { error: `Product saved, but the making-of photos were not: ${photos.error}` };
                }
                await updateProduct(String(savedProduct._id), { processPhotos: photos.urls });
            }
            await notifyUrlUpdate([`https://www.kalaconnect.me/product/${savedProduct._id}`]);
        }

        revalidatePath('/dashboard/products');
        revalidatePath('/explore');
        revalidatePath('/');

        return { success: true, product: null };
    } catch (error) {
        console.error("Error in saveProductAction:", error);
        return { error: "Failed to save the product." };
    }
}

async function getProductByIdForAction(id: string) {
    try {
        const { getDb } = await import('@/lib/mongodb');
        const { ObjectId } = await import('mongodb');
        if (typeof id !== 'string' || !ObjectId.isValid(id)) return null;
        const db = await getDb();
        return await db.collection('products').findOne({ _id: new ObjectId(id) });
    } catch {
        return null;
    }
}

export async function deleteProductAction(productId: string, authToken?: string) {
    try {
        const user = await getCurrentUser(authToken);
        if (!user) {
            return { error: "Authentication required." };
        }
        if (user.role !== 'artisan' && user.role !== 'admin') {
            return { error: "Only artisans can delete products." };
        }

        const product = await getProductByIdForAction(productId);
        if (!product) {
            return { error: "Product not found." };
        }
        if (user.role !== 'admin' && product.artisanId !== user.userId) {
            return { error: "You can only delete your own products." };
        }

        const result = await deleteProductDb(productId);
        await notifyUrlRemoval([`https://www.kalaconnect.me/product/${productId}`]);
        revalidatePath('/dashboard/products');
        revalidatePath('/explore');
        revalidatePath('/');
        revalidatePath('/admin');
        return { success: result };
    } catch (error) {
        console.error("Error in deleteProductAction:", error);
        return { error: "Failed to delete the product." };
    }
}

export async function updateOrderStatusAction(
  orderId: string,
  status: 'Processing' | 'Confirmed' | 'Shipped' | 'Delivered' | 'Cancelled',
  note?: string,
  authToken?: string
) {
    try {
        const user = await getCurrentUser(authToken);
        if (!user) {
            return { error: "Authentication required." };
        }
        // Same rules as the API: role permissions, allowed transitions, stock release
        const result = await changeOrderStatus({
            orderId,
            status,
            note,
            actor: { id: user.userId, role: user.role, name: user.name, email: user.email },
        });
        if (!result.ok) {
            return { error: result.error };
        }
        revalidatePath('/dashboard/orders');
        revalidatePath('/admin');
        return { success: true, order: { id: result.order._id, status: result.order.status } };
    } catch (error) {
        console.error("Error in updateOrderStatusAction:", error);
        return { error: "Failed to update order status." };
    }
}
