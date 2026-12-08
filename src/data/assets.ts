// Local high-fidelity studio assets generated for Drip & Ratio
export const DESIGN_ASSETS = {
  logo: '/images/drip_ratio_logo_1796628290592.jpg',
  profile: '/images/barista_avatar_1796628295345.jpg',
  beansCupping: '/images/coffee_beans_cupping_1796628292388.jpg',
  kettlePour: '/images/gooseneck_kettle_pour_1796628293826.jpg',
  beansCraft: '/images/coffee_beans_cupping_1796628292388.jpg',
} as const;

const LEGACY_ASSET_PREFIX = '/src/assets/images/';
const CURRENT_ASSET_PREFIX = '/images/';

export function migrateLegacyAssetUrl(url?: string): string | undefined {
  if (!url) return url;
  if (url.startsWith(LEGACY_ASSET_PREFIX)) {
    return `${CURRENT_ASSET_PREFIX}${url.slice(LEGACY_ASSET_PREFIX.length)}`;
  }
  return url;
}
