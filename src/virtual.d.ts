declare module "virtual:hualy-assets" {
  export const assets: Record<string, { body: string; type: string }>;
}
declare module "virtual:hualy-example" {
  export const example: import("../supabase/functions/_shared/types").View;
}
declare module "*.png" {
  const src: string;
  export default src;
}
