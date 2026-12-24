const KNOWLEDGE_BASE = [
  {
    id: 'platform-overview',
    title: 'Platform Overview',
    category: 'general',
    content: `KalaConnect (कलाConnect) is India's trusted marketplace for authentic handcrafted art. We connect traditional artisans directly with buyers across India and globally. The platform features Madhubani paintings from Bihar, Warli tribal art from Maharashtra, Tanjore gold-leaf paintings from Tamil Nadu, Pichwai devotional art from Rajasthan, Rajasthani miniatures, handwoven Banarasi silk and Kanchipuram sarees, traditional sculptures, and more. Every artisan is verified, every piece is authentic, and 80-90% of the sale price reaches the maker directly.`,
    tags: ['overview', 'mission', 'artforms', 'artisans']
  },
  {
    id: 'artisan-onboarding',
    title: 'Artisan Onboarding & Verification',
    category: 'artisan',
    content: `To sell on कलाConnect, artisans must register at /register?role=artisan. The process: 1) Sign up with email/password or Google. 2) Complete email verification (link sent to inbox). 3) Profile is reviewed for authenticity — we verify the artisan's identity, training, community origin, and artistic lineage. 4) Once approved, you can upload products from your dashboard. Required: clear product photos, accurate descriptions, pricing, and stock. We document each artisan's background, techniques, and heritage for buyer transparency.`,
    tags: ['onboarding', 'verification', 'registration', 'approval', 'profile']
  },
  {
    id: 'product-upload',
    title: 'Uploading Products',
    category: 'artisan',
    content: `From your Artisan Dashboard → My Products → Add Painting. Fill in: Product Name (min 3 chars), Artisan Culture (e.g., Madhubani, Warli), Craft Techniques, Materials, Dimensions, Region, Product Image (required), Price (INR), Stock quantity. You can write your own description or use AI to generate one (optional). Status: Draft or Active. Products go live immediately when set to Active. You can edit or archive products anytime.`,
    tags: ['products', 'upload', 'dashboard', 'description', 'ai', 'pricing', 'stock']
  },
  {
    id: 'orders-management',
    title: 'Managing Orders',
    category: 'artisan',
    content: `When a buyer places an order, it appears in your Dashboard → Orders and Dashboard → Overview (Recent Orders). You must update the order status as you process it: Processing → Confirmed → Shipped → Delivered. Use the "Track" button to update status. Add tracking numbers when shipped. Orders are Cash on Delivery — buyer pays on delivery. You receive payment after successful delivery (minus platform fee). Cancelled orders return stock automatically.`,
    tags: ['orders', 'status', 'tracking', 'cod', 'payment', 'cancellation', 'dashboard']
  },
  {
    id: 'payments-fees',
    title: 'Payments & Platform Fees',
    category: 'artisan',
    content: `All orders are Cash on Delivery (COD). कलाConnect collects the payment from the buyer on delivery and transfers your share (80-90% of sale price) to your registered bank account within 7-10 business days after delivery confirmation. Platform fee is 10-20% depending on the art category. No upfront listing fees. Payouts require verified bank account details in your Profile.`,
    tags: ['payments', 'fees', 'cod', 'payout', 'bank', 'commission']
  },
  {
    id: 'marketing-tools',
    title: 'Marketing & Promotion Tools',
    category: 'artisan',
    content: `कलाConnect provides built-in marketing tools: 1) AI Marketing Content Generator (Dashboard → Marketing) creates social media posts, email campaigns, and product stories tailored to your art. 2) Featured Products carousel on homepage (curated by team). 3) Artisan profile pages with your story, heritage, and techniques. 4) Blog features for artisan spotlights. 5) SEO-optimized product pages with schema markup. You can share product links directly on WhatsApp, Instagram, Facebook.`,
    tags: ['marketing', 'ai', 'social media', 'promotion', 'seo', 'blog', 'features']
  },
  {
    id: 'analytics',
    title: 'Sales Analytics',
    category: 'artisan',
    content: `Dashboard → Analytics shows: Total Revenue, Total Orders, Top-Selling Product, Revenue by Month (bar chart), Orders by Status (pie chart). Use this to understand demand patterns, plan inventory, and adjust pricing. Data updates in real-time as orders progress.`,
    tags: ['analytics', 'revenue', 'charts', 'insights', 'dashboard']
  },
  {
    id: 'buyer-experience',
    title: 'Buyer Experience & Policies',
    category: 'buyer',
    content: `Buyers browse at /explore, filter by art form, price, region. Product pages show artisan story, materials, dimensions. Checkout is COD only — pay on delivery. Pan-India delivery with tracking. 7-day return policy for damaged/incorrect items. Buyer protection: full refund if item not as described. Wishlist to save favorites. Order tracking with status history.`,
    tags: ['buyer', 'checkout', 'cod', 'returns', 'wishlist', 'tracking', 'delivery']
  },
  {
    id: 'support-policies',
    title: 'Support, Disputes & Policies',
    category: 'general',
    content: `Contact: /contact page or email support@kalaconnect.me. Disputes: Raise via order tracking page. कलाConnect mediates between buyer and artisan. Refunds for: damaged in transit, not as described, non-delivery. Artisan penalties for: fake products, repeated cancellations, policy violations. Terms: /terms, Privacy: /privacy, Cookies: /cookies.`,
    tags: ['support', 'contact', 'disputes', 'refunds', 'penalties', 'terms', 'privacy']
  },
  {
    id: 'ai-features',
    title: 'AI Features for Artisans',
    category: 'artisan',
    content: `1) Product Description Generator: Upload image + fill culture/technique/materials → AI writes a compelling description (optional, you can write your own). 2) Marketing Content Generator: Creates Instagram captions, Facebook posts, email newsletters, WhatsApp messages tailored to your product and art form. 3) Chatbot Assistant: This chat — answers questions about कलाConnect policies, setup, marketing, orders, payments. 4) All AI features are free for verified artisans.`,
    tags: ['ai', 'description', 'marketing', 'chatbot', 'generator', 'features']
  },
  {
    id: 'art-forms-guide',
    title: 'Indian Art Forms on कलाConnect',
    category: 'general',
    content: `Major art forms: Madhubani (Bihar) — intricate line drawings with natural pigments; Warli (Maharashtra) — tribal geometric wall art; Tanjore (Tamil Nadu) — gold-leaf paintings on wood; Pichwai (Rajasthan) — devotional cloth paintings of Krishna; Rajasthani Miniatures — detailed court paintings; Banarasi Silk (UP) — brocade weaving; Kanchipuram (Tamil Nadu) — silk sarees with zari; Terracotta & Bronze sculptures; Dhokra metal casting; Blue Pottery (Jaipur). Each has dedicated artisan communities.`,
    tags: ['artforms', 'madhubani', 'warli', 'tanjore', 'pichwai', 'miniatures', 'textiles', 'sculpture']
  },
  {
    id: 'shipping-delivery',
    title: 'Shipping & Delivery',
    category: 'general',
    content: `Pan-India delivery via trusted logistics partners. Artisan packs and hands over to courier (we provide shipping labels). Delivery typically 3-7 business days. COD available everywhere. Buyer tracks via order page. International shipping on request (contact support). Artisan responsible for secure packaging — use bubble wrap, sturdy boxes, waterproof wrapping for paintings.`,
    tags: ['shipping', 'delivery', 'logistics', 'packaging', 'cod', 'international']
  },
  {
    id: 'account-profile',
    title: 'Account & Profile Management',
    category: 'general',
    content: `Dashboard → Profile: Update name, bio, location, bank details for payouts, profile photo. Artisans: add artistic heritage, training, lineage, techniques, story. Buyers: saved addresses, order history, wishlist. Change password, email preferences. Delete account option (removes all data). Two-factor authentication not yet available.`,
    tags: ['profile', 'account', 'bank', 'bio', 'password', 'addresses', 'heritage']
  },
  {
    id: 'kala-passport',
    title: 'Kala Passport (authenticity certificate)',
    category: 'general',
    content: `Every piece sold on कलाConnect gets a Kala Passport: a card with a QR code and a code like KC-7Q2M-X9TB-4HRA. It is issued automatically when the artisan confirms the order. Artisans print the cards from Dashboard → Orders → Passport and put one in each parcel. Anyone can scan the QR or enter the code at kalaconnect.me/verify to see the artisan, art form, technique, materials, where it was made, making-of photos and video. It never shows the buyer's name, address or price. Passports are signed, so a tampered one shows a warning; if the order is cancelled the passport is revoked. To make passports rich, fill "How it's made" on the product form: making-of photos (up to 3) and a YouTube or Instagram video link.`,
    tags: ['passport', 'authenticity', 'qr', 'verify', 'certificate', 'genuine', 'card', 'making-of', 'video']
  },
  {
    id: 'voice-listing',
    title: 'List a product by voice (Hindi or any language)',
    category: 'artisan',
    content: `On Dashboard → My Products → Add Painting, use "बोलकर लिस्टिंग बनाइए / List by voice". Upload the product photo first, then press Start recording and speak for up to 1 minute in Hindi, English or your own language: what the piece is, how you made it, materials, size and price. You can also upload a WhatsApp voice note. Press "Fill the form" and the AI fills the name, description (in English and Hindi), category and craft details. Always check every field before pressing Save — nothing is saved automatically. Limit: a few recordings every 10 minutes.`,
    tags: ['voice', 'hindi', 'recording', 'listing', 'audio', 'whatsapp', 'product', 'upload', 'ai']
  },
  {
    id: 'custom-commissions',
    title: 'Custom orders (commissions)',
    category: 'general',
    content: `Buyers can ask an artisan for a piece made just for them using "Request a custom piece" on any product page. Flow: 1) Buyer sends the request (details, size, occasion, budget, date, up to 2 reference photos). 2) The artisan replies from Dashboard → Custom Requests with a price and number of days, or declines. 3) The buyer accepts the quote with a shipping address; this creates a normal Cash on Delivery order. 4) Artisan and buyer can message and share progress photos. 5) The artisan marks it Ready, then ships and updates the order like any other. Both get email updates. A buyer can cancel before accepting; after that, the order can be cancelled only before it ships.`,
    tags: ['commission', 'custom', 'made to order', 'quote', 'request', 'personalised', 'bespoke']
  },
  {
    id: 'gifting',
    title: 'Gift orders and bulk gifting',
    category: 'buyer',
    content: `At checkout, tick "This is a gift" to add the recipient's name and a message (up to 300 characters). The message is printed on the Kala Passport card in the parcel and artisans are asked not to put a price or bill inside. For 10 or more gifts (Diwali, weddings, corporate), use the enquiry form at kalaconnect.me/gifting; the team replies with artisans, samples and a quote.`,
    tags: ['gift', 'gifting', 'corporate', 'wedding', 'diwali', 'bulk', 'message']
  },
];

export function retrieveContext(query: string, topK = 4): string {
  const lowerQuery = query.toLowerCase();
  const keywords = lowerQuery.split(/\s+/).filter(w => w.length > 2);

  const scored = KNOWLEDGE_BASE.map(item => {
    let score = 0;
    const searchText = (item.title + ' ' + item.content + ' ' + item.tags.join(' ')).toLowerCase();
    for (const kw of keywords) {
      if (searchText.includes(kw)) score += 1;
      if (item.tags.some(t => t.includes(kw))) score += 2;
      if (item.title.toLowerCase().includes(kw)) score += 3;
    }
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const relevant = scored.filter(s => s.score > 0).slice(0, topK);

  if (relevant.length === 0) return '';

  return relevant.map(r => `## ${r.item.title}\n${r.item.content}`).join('\n\n---\n\n');
}

export function isKalaConnectRelated(query: string): boolean {
  const lowerQuery = query.toLowerCase();
  const kalaKeywords = [
    'kalaconnect', 'कलाconnect', 'kala connect', 'artisan', 'artisans',
    'madhubani', 'warli', 'tanjore', 'pichwai', 'miniature', 'banarasi',
    'kanchipuram', 'saree', 'sarees', 'silk', 'textile', 'weaving',
    'painting', 'sculpture', 'dhokra', 'terracotta', 'blue pottery',
    'handicraft', 'handcrafted', 'handmade', 'indian art', 'traditional art',
    'marketplace', 'platform', 'dashboard', 'order', 'orders', 'product',
    'products', 'upload', 'sell', 'selling', 'shop', 'profile', 'verify',
    'verification', 'onboard', 'onboarding', 'payment', 'payout', 'fee',
    'commission', 'cod', 'cash on delivery', 'shipping', 'delivery',
    'tracking', 'return', 'refund', 'dispute', 'cancel', 'analytics',
    'revenue', 'marketing', 'promote', 'social media', 'seo', 'blog',
    'ai', 'description', 'chatbot', 'assistant', 'support', 'contact',
    'terms', 'privacy', 'policy', 'pricing', 'price', 'stock', 'inventory',
    'artisan culture', 'craft technique', 'material', 'dimension', 'region',
    'art form', 'art forms', 'indian craft', 'heritage', 'lineage', 'training'
  ];

  return kalaKeywords.some(kw => lowerQuery.includes(kw));
}