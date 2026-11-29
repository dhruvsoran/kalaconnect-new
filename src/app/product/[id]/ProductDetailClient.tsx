'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { ShoppingCart, Heart } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/auth';

interface ProductDetailClientProps {
  product: {
    _id: string;
    name: string;
    description: string;
    price: number;
    image: string;
    artisanId: string;
    artisanName: string;
    stock?: number;
  };
}

export function ProductDetailClient({ product }: ProductDetailClientProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useUser();
  const [isLoading, setIsLoading] = useState(false);
  const soldOut = typeof product.stock === 'number' && product.stock <= 0;

  const handleAddToCart = async () => {
    if (!user) {
      toast({
        variant: 'destructive',
        title: 'Authentication Required',
        description: 'Please login to add items to your cart.',
      });
      router.push('/login');
      return;
    }

    if (user.role === 'artisan' || user.role === 'admin') {
      toast({
        variant: 'destructive',
        title: 'Buyer account needed',
        description: 'Switch to your buyer account from the dashboard to shop.',
      });
      return;
    }

    setIsLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/db/carts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'add',
          product: {
            id: product._id,
            name: product.name,
            description: product.description,
            price: product.price,
            image: product.image,
            artisanId: product.artisanId,
            artisanName: product.artisanName,
          },
        }),
      });
      const json = await res.json();
      if (json.error) {
        toast({ variant: 'destructive', title: 'Failed to add to cart', description: json.error });
        return;
      }
      window.dispatchEvent(new Event('cartUpdated'));
      toast({
        title: 'Added to Cart!',
        description: `${product.name} added to your cart.`,
      });
    } catch {
      toast({ variant: 'destructive', title: 'Failed to add to cart' });
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddToWishlist = () => {
    if (!user) {
      toast({
        variant: 'destructive',
        title: 'Authentication Required',
        description: 'Please login to add items to your wishlist.',
      });
      router.push('/login');
      return;
    }

    if (user.role === 'artisan' || user.role === 'admin') {
      toast({
        variant: 'destructive',
        title: 'Not Allowed',
        description: 'Artists/Admins cannot add to wishlist.',
      });
      return;
    }

    try {
      const stored = localStorage.getItem('wishlist');
      const wishlist = stored ? JSON.parse(stored) : [];
      const exists = wishlist.some((item: any) => item.name === product.name);
      
      if (exists) {
        toast({ title: 'Already in wishlist' });
        return;
      }

      wishlist.push({
        id: product._id,
        name: product.name,
        description: product.description,
        price: product.price,
        image: product.image,
        artisanId: product.artisanId,
        artisanName: product.artisanName,
      });
      
      localStorage.setItem('wishlist', JSON.stringify(wishlist));
      window.dispatchEvent(new Event('wishlistUpdated'));
      toast({
        title: 'Added to Wishlist!',
        description: `${product.name} added to your wishlist.`,
      });
    } catch {
      toast({ variant: 'destructive', title: 'Failed to add to wishlist' });
    }
  };

  return (
    <div className="flex gap-3">
      <Button
        size="lg"
        className="flex-1"
        onClick={handleAddToCart}
        disabled={isLoading || soldOut}
      >
        <ShoppingCart className="mr-2 h-5 w-5" />
        {soldOut ? 'Sold Out' : isLoading ? 'Adding...' : 'Add to Cart'}
      </Button>
      <Button
        size="lg"
        variant="outline"
        onClick={handleAddToWishlist}
      >
        <Heart className="h-5 w-5" />
      </Button>
    </div>
  );
}
