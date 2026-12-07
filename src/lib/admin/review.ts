// Must match required_checks in public.review_sale().
export const REVIEW_CHECKLIST = [
  { key: "real_estate_sale", label: "This is a real estate, downsizing or moving sale" },
  { key: "photos_appropriate", label: "Photos are appropriate" },
  { key: "no_personal_info", label: "No personal documents, mail or faces visible" },
  { key: "address_valid", label: "The address is valid" },
  { key: "no_prohibited_items", label: "No prohibited items" },
] as const;
