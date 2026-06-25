export const categories = [
  { slug: "fashion", name: "Fashion", emoji: "👗", color: "from-pink-400 to-rose-500" },
  { slug: "phones", name: "Phones", emoji: "📱", color: "from-sky-400 to-blue-600" },
  { slug: "watches", name: "Watches", emoji: "⌚", color: "from-amber-400 to-orange-500" },
  { slug: "jewellery", name: "Jewellery", emoji: "💎", color: "from-fuchsia-400 to-purple-600" },
  { slug: "beauty", name: "Beauty", emoji: "💄", color: "from-rose-400 to-red-500" },
  { slug: "groceries", name: "Groceries", emoji: "🛒", color: "from-lime-400 to-green-600" },
  { slug: "electronics", name: "Electronics", emoji: "🔌", color: "from-slate-400 to-slate-700" },
  { slug: "appliances", name: "Appliances", emoji: "🏠", color: "from-teal-400 to-emerald-600" },
];

export const products = [
  { id: "p1", name: "Wireless Earbuds Pro", price: 24500, oldPrice: 32000, rating: 4.8, sold: 1240, vendor: "SoundHub NG", emoji: "🎧" },
  { id: "p2", name: "Men's Premium Sneakers", price: 38900, oldPrice: 49000, rating: 4.6, sold: 845, vendor: "KickStreet", emoji: "👟" },
  { id: "p3", name: "Classic Leather Watch", price: 52000, oldPrice: 70000, rating: 4.9, sold: 412, vendor: "TimePiece", emoji: "⌚" },
  { id: "p4", name: "Smart 4K Android TV", price: 285000, oldPrice: 320000, rating: 4.7, sold: 180, vendor: "MegaTech", emoji: "📺" },
  { id: "p5", name: "Hydrating Face Serum", price: 8500, oldPrice: 12000, rating: 4.5, sold: 2104, vendor: "GlowLab", emoji: "🧴" },
  { id: "p6", name: "Duffel Travel Bag", price: 18900, oldPrice: 24000, rating: 4.4, sold: 322, vendor: "Roam Co.", emoji: "🎒" },
  { id: "p7", name: "Gold Chain Necklace", price: 145000, oldPrice: 180000, rating: 4.9, sold: 96, vendor: "Aurum", emoji: "💎" },
  { id: "p8", name: "Wireless Phone Charger", price: 12500, oldPrice: 16000, rating: 4.3, sold: 678, vendor: "ChargeIt", emoji: "🔋" },
];

export const services = [
  { id: "s1", name: "Laundry & Dry Cleaning", icon: "👕", from: 1500, rating: 4.7 },
  { id: "s2", name: "Home Cleaning", icon: "🧹", from: 5000, rating: 4.8 },
  { id: "s3", name: "Plumbing", icon: "🔧", from: 3500, rating: 4.5 },
  { id: "s4", name: "Electrical Repair", icon: "💡", from: 4000, rating: 4.6 },
  { id: "s5", name: "Tailoring", icon: "✂️", from: 2500, rating: 4.9 },
  { id: "s6", name: "Graphic Design", icon: "🎨", from: 10000, rating: 4.7 },
  { id: "s7", name: "Web Development", icon: "💻", from: 80000, rating: 4.8 },
  { id: "s8", name: "Delivery", icon: "🛵", from: 1500, rating: 4.6 },
];

export const vendors = [
  { id: "v1", name: "SoundHub NG", rating: 4.8, products: 124, emoji: "🎧" },
  { id: "v2", name: "KickStreet", rating: 4.7, products: 86, emoji: "👟" },
  { id: "v3", name: "GlowLab", rating: 4.9, products: 52, emoji: "🧴" },
  { id: "v4", name: "MegaTech", rating: 4.6, products: 213, emoji: "📺" },
];

export const reviews = [
  { id: 1, name: "Amaka O.", text: "KuExpress is my go-to for airtime and groceries. Super fast!", rating: 5 },
  { id: 2, name: "Chinedu E.", text: "Paid my electricity bill in 30 seconds. Love the wallet feature.", rating: 5 },
  { id: 3, name: "Fatima B.", text: "The marketplace has great deals and quick delivery.", rating: 4 },
];

export const transactions = [
  { id: "t1", type: "credit", title: "Wallet Funding", amount: 50000, date: "Today, 10:24 AM", status: "Success" },
  { id: "t2", type: "debit", title: "MTN Airtime", amount: 2000, date: "Today, 09:10 AM", status: "Success" },
  { id: "t3", type: "debit", title: "Order #KX-2918", amount: 24500, date: "Yesterday", status: "Success" },
  { id: "t4", type: "debit", title: "EKEDC Electricity", amount: 8500, date: "Yesterday", status: "Success" },
  { id: "t5", type: "credit", title: "Referral Bonus", amount: 500, date: "2 days ago", status: "Success" },
  { id: "t6", type: "debit", title: "DSTV Compact", amount: 12500, date: "3 days ago", status: "Success" },
];

export const formatNaira = (n: number) =>
  "₦" + n.toLocaleString("en-NG", { maximumFractionDigits: 0 });
