import type { RoomKind } from "./rooms";

/**
 * Common things found at Australian estate sales, for one-tap naming of standout items.
 * Each tag gives the item a name and a category; `rooms` decides which rooms list it first.
 * Content, not configuration: edit freely.
 */
export interface Tag {
  label: string;
  category: string;
  rooms: readonly RoomKind[];
}

const t = (label: string, category: string, ...rooms: RoomKind[]): Tag => ({ label, category, rooms });

export const TAGS: readonly Tag[] = [
  // Living
  t("Sofa", "furniture", "living", "granny_flat"),
  t("Armchair", "furniture", "living", "bedroom", "granny_flat"),
  t("Coffee table", "furniture", "living", "granny_flat"),
  t("Sideboard", "furniture", "living", "dining"),
  t("Bookcase", "furniture", "living", "study", "bedroom"),
  t("TV unit", "furniture", "living"),
  t("Display cabinet", "furniture", "living", "dining"),
  t("Side table", "furniture", "living", "bedroom"),
  t("Lamp", "furniture", "living", "bedroom", "study"),
  t("Rug", "furniture", "living", "dining", "bedroom"),
  t("Artwork", "art", "living", "dining", "bedroom", "study"),
  t("Mirror", "furniture", "living", "bedroom"),
  t("Clock", "collectables", "living", "dining"),
  t("Record player", "vinyl_music", "living", "study"),
  t("Records", "vinyl_music", "living", "study", "storage"),
  t("Piano", "vinyl_music", "living"),
  t("Television", "electronics", "living", "bedroom"),
  t("Stereo", "electronics", "living", "study"),
  t("Books", "books", "living", "study", "bedroom", "storage"),
  t("Ornaments", "collectables", "living", "dining"),
  t("Heater", "appliances", "living", "bedroom"),
  t("Fan", "appliances", "living", "bedroom"),
  // Dining
  t("Dining table", "furniture", "dining", "kitchen"),
  t("Dining chairs", "furniture", "dining", "kitchen"),
  t("Buffet", "furniture", "dining"),
  t("China cabinet", "furniture", "dining"),
  t("Dinner set", "china_glass", "dining", "kitchen"),
  t("Glassware", "china_glass", "dining", "kitchen"),
  t("Crystal", "china_glass", "dining"),
  t("Royal Doulton", "china_glass", "dining", "living"),
  t("Silverware", "kitchenware", "dining"),
  t("Tea set", "china_glass", "dining", "kitchen"),
  // Kitchen
  t("Fridge", "appliances", "kitchen", "laundry", "garage"),
  t("Freezer", "appliances", "kitchen", "laundry", "garage"),
  t("Dishwasher", "appliances", "kitchen"),
  t("Microwave", "appliances", "kitchen"),
  t("Stand mixer", "appliances", "kitchen"),
  t("Coffee machine", "appliances", "kitchen"),
  t("Toaster", "appliances", "kitchen"),
  t("Kettle", "appliances", "kitchen"),
  t("Pots and pans", "kitchenware", "kitchen"),
  t("Cast iron cookware", "kitchenware", "kitchen"),
  t("Utensils", "kitchenware", "kitchen"),
  t("Baking tins", "kitchenware", "kitchen"),
  t("Pyrex", "kitchenware", "kitchen"),
  t("Kitchen table", "furniture", "kitchen"),
  t("Bar stools", "furniture", "kitchen"),
  t("Canisters", "kitchenware", "kitchen"),
  // Bedroom
  t("Bed", "furniture", "bedroom", "granny_flat"),
  t("Bedside table", "furniture", "bedroom"),
  t("Dresser", "furniture", "bedroom"),
  t("Chest of drawers", "furniture", "bedroom"),
  t("Wardrobe", "furniture", "bedroom"),
  t("Dressing table", "furniture", "bedroom"),
  t("Blanket box", "furniture", "bedroom", "storage"),
  t("Linen", "clothing_textiles", "bedroom", "laundry", "storage"),
  t("Quilts", "clothing_textiles", "bedroom", "storage"),
  t("Clothing", "clothing_textiles", "bedroom"),
  t("Handbags", "clothing_textiles", "bedroom"),
  t("Shoes", "clothing_textiles", "bedroom"),
  t("Jewellery", "jewellery", "bedroom"),
  t("Watches", "jewellery", "bedroom"),
  t("Toys", "toys", "bedroom", "storage"),
  t("Dolls", "toys", "bedroom", "storage"),
  // Study
  t("Desk", "furniture", "study", "bedroom"),
  t("Office chair", "furniture", "study"),
  t("Filing cabinet", "furniture", "study", "garage"),
  t("Computer", "electronics", "study"),
  t("Printer", "electronics", "study"),
  t("Camera", "electronics", "study", "living"),
  t("Typewriter", "collectables", "study"),
  t("Stamps", "collectables", "study"),
  t("Coins", "collectables", "study"),
  t("Maps and prints", "art", "study"),
  // Laundry
  t("Washing machine", "appliances", "laundry"),
  t("Dryer", "appliances", "laundry"),
  t("Ironing board", "other", "laundry"),
  t("Vacuum cleaner", "appliances", "laundry", "storage"),
  t("Sewing machine", "sewing_craft", "laundry", "bedroom", "study", "storage"),
  t("Fabric", "sewing_craft", "laundry", "storage"),
  t("Craft supplies", "sewing_craft", "study", "storage"),
  t("Knitting supplies", "sewing_craft", "living", "storage"),
  // Garage and shed
  t("Power tools", "tools_workshop", "garage", "shed"),
  t("Hand tools", "tools_workshop", "garage", "shed"),
  t("Workbench", "tools_workshop", "garage", "shed"),
  t("Tool chest", "tools_workshop", "garage", "shed"),
  t("Drill", "tools_workshop", "garage", "shed"),
  t("Saw", "tools_workshop", "garage", "shed"),
  t("Bench vice", "tools_workshop", "garage", "shed"),
  t("Ladder", "tools_workshop", "garage", "shed"),
  t("Shelving", "furniture", "garage", "shed", "storage"),
  t("Compressor", "tools_workshop", "garage", "shed"),
  t("Welder", "tools_workshop", "garage", "shed"),
  t("Car parts", "vehicles_trailers", "garage"),
  t("Car", "vehicles_trailers", "garage", "outdoor"),
  t("Trailer", "vehicles_trailers", "garage", "outdoor"),
  t("Bicycle", "outdoor_camping", "garage", "shed"),
  t("Fishing gear", "outdoor_camping", "garage", "shed"),
  t("Camping gear", "outdoor_camping", "garage", "shed", "storage"),
  t("Esky", "outdoor_camping", "garage", "shed"),
  t("Golf clubs", "outdoor_camping", "garage", "storage"),
  t("Second fridge", "appliances", "garage"),
  // Outdoor
  t("Lawn mower", "garden", "shed", "garage", "outdoor"),
  t("Ride-on mower", "garden", "shed", "garage", "outdoor"),
  t("Whipper snipper", "garden", "shed", "garage"),
  t("Garden tools", "garden", "shed", "outdoor"),
  t("Pot plants", "garden", "outdoor"),
  t("Garden pots", "garden", "outdoor"),
  t("Outdoor setting", "furniture", "outdoor"),
  t("Barbecue", "outdoor_camping", "outdoor"),
  t("Wheelbarrow", "garden", "shed", "outdoor"),
  t("Hose and reel", "garden", "outdoor", "shed"),
  t("Outdoor umbrella", "outdoor_camping", "outdoor"),
  // Anywhere
  t("Mid-century furniture", "mid_century", "living", "dining", "bedroom"),
  t("Antique furniture", "antiques", "living", "dining", "bedroom"),
  t("Collectables", "collectables", "living", "study", "storage"),
  t("Christmas decorations", "other", "storage", "garage"),
  t("Suitcases", "other", "storage", "bedroom"),
  t("Boxes of mixed items", "other", "storage", "garage", "shed"),
];

/**
 * Tags for a room: those common in it first (in list order), then everything else A–Z.
 * With a query, only matching tags, room ones still first.
 */
export function tagsForRoom(kind: RoomKind | null, query = ""): { common: Tag[]; other: Tag[] } {
  const q = query.trim().toLowerCase();
  const matches = q ? TAGS.filter((tag) => tag.label.toLowerCase().includes(q)) : TAGS;
  const common = kind ? matches.filter((tag) => tag.rooms.includes(kind)) : [];
  const other = matches.filter((tag) => !common.includes(tag)).sort((a, b) => a.label.localeCompare(b.label));
  return { common, other };
}

export function findTag(label: string): Tag | undefined {
  const l = label.trim().toLowerCase();
  return TAGS.find((tag) => tag.label.toLowerCase() === l);
}

/** A sensible category when the seller typed a name that isn't a tag. */
export function defaultCategoryForRoom(kind: RoomKind | null): string {
  switch (kind) {
    case "kitchen":
      return "kitchenware";
    case "garage":
    case "shed":
      return "tools_workshop";
    case "outdoor":
      return "garden";
    case "laundry":
      return "appliances";
    case "storage":
    case "other":
    case null:
      return "other";
    default:
      return "furniture";
  }
}
