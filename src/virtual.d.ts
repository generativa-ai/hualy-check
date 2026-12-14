declare module "virtual:hualy-assets" {
  export const assets: Record<string, { body: string; type: string; base64?: boolean }>;
}
declare module "virtual:hualy-example" {
  export const example: import("../supabase/functions/_shared/types").View;
}
declare module "*.png" {
  const src: string;
  export default src;
}
declare module "virtual:hualy-art" {
  export const art:{base:string;glyphs:Record<string,[number,string]>};
}
