import {
  Shirt, Smartphone, Watch, Gem, Sparkles, ShoppingBasket, Plug, House,
  Brush, Wrench, Lightbulb, Scissors, Palette, Code, Bike, Headphones,
  Footprints, Tv, Droplet, BatteryCharging, Backpack, Zap, Wifi, Radio,
  type LucideIcon,
} from "lucide-react";

export const categoryIcons: Record<string, LucideIcon> = {
  fashion: Shirt,
  phones: Smartphone,
  watches: Watch,
  jewellery: Gem,
  beauty: Sparkles,
  groceries: ShoppingBasket,
  electronics: Plug,
  appliances: House,
};

export const serviceIcons: Record<string, LucideIcon> = {
  "Laundry & Dry Cleaning": Shirt,
  "Home Cleaning": Brush,
  "Plumbing": Wrench,
  "Electrical Repair": Lightbulb,
  "Tailoring": Scissors,
  "Graphic Design": Palette,
  "Web Development": Code,
  "Delivery": Bike,
};

export const productIconHints: Record<string, LucideIcon> = {
  earbuds: Headphones, headphone: Headphones, headphones: Headphones,
  sneaker: Footprints, shoe: Footprints,
  watch: Watch,
  tv: Tv, television: Tv,
  serum: Droplet, cream: Droplet,
  bag: Backpack,
  necklace: Gem, chain: Gem, ring: Gem,
  charger: BatteryCharging, battery: BatteryCharging,
  phone: Smartphone, mobile: Smartphone,
  radio: Radio,
};

export function iconForProduct(name: string): LucideIcon {
  const n = name.toLowerCase();
  for (const k of Object.keys(productIconHints)) {
    if (n.includes(k)) return productIconHints[k];
  }
  return ShoppingBasket;
}

export { Zap, Wifi, Tv, Smartphone };
