import { DimensionOption, StylePreset } from '../types';

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'neon-cyber-luxury',
    labelAr: 'نيون أزرق وأوبسيديان',
    labelEn: 'Neon Blue & Obsidian',
    promptSuffix:
      'sleek obsidian dark backdrop with electric neon cyan and sapphire blue rim lighting, ultra-modern editorial photography, 8k',
    swatch: 'from-[#BAE6FD] via-[#00E5FF] to-[#0F172A]',
  },
  {
    id: 'haute-horology',
    labelAr: 'دقة الكريستال والبلاتين',
    labelEn: 'Crystal & Platinum',
    promptSuffix:
      'macro product photography, sapphire crystal reflections, deep midnight dark backdrop, ice-blue rim light, museum grade detail',
    swatch: 'from-[#E0F2FE] via-[#60A5FA] to-[#090D16]',
  },
  {
    id: 'neo-arabesque',
    labelAr: 'عمارة مستقبلية فاخرة',
    labelEn: 'Neo-Future Architecture',
    promptSuffix:
      'modern luxury architecture, cool slate stone and backlit azure glass latticework, dramatic twilight volumetric light, architectural digest',
    swatch: 'from-[#7DD3FC] via-[#0284C7] to-[#0B1120]',
  },
  {
    id: 'silk-noir',
    labelAr: 'حرير ونحت ثلاثي الأبعاد',
    labelEn: '3D Liquid Silk',
    promptSuffix:
      'smooth liquid obsidian silk sculpture with glowing electric-blue ribbons, octane render 3D art, soft subsurface scattering, sleek minimalism',
    swatch: 'from-[#A5F3FC] via-[#2563EB] to-[#05070B]',
  },
  {
    id: 'emerald-velvet',
    labelAr: 'زمرد وياقوت داكن',
    labelEn: 'Sapphire Velvet',
    promptSuffix:
      'deep sapphire velvet and dark titanium atmosphere, moody luxury film grain, Leica 50mm f/1.2 look, rich shadows',
    swatch: 'from-[#67E8F9] via-[#0E7490] to-[#041E2B]',
  },
];

export const IMAGE_DIMENSIONS: DimensionOption[] = [
  {
    id: '1:1-1920',
    ratioLabel: '1:1',
    labelAr: 'مربع فائق',
    labelEn: 'UHD Square',
    width: 1920,
    height: 1920,
  },
  {
    id: '16:9-1920',
    ratioLabel: '16:9',
    labelAr: 'أفقي FHD',
    labelEn: 'FHD Wide',
    width: 1920,
    height: 1080,
  },
  {
    id: '9:16-1080',
    ratioLabel: '9:16',
    labelAr: 'طولي FHD',
    labelEn: 'FHD Vertical',
    width: 1080,
    height: 1920,
  },
  {
    id: '3:2-1920',
    ratioLabel: '3:2',
    labelAr: 'تصويري أفقي',
    labelEn: '3:2 Classic',
    width: 1920,
    height: 1280,
  },
  {
    id: '2:3-1280',
    ratioLabel: '2:3',
    labelAr: 'بورتريه طولي',
    labelEn: '2:3 Portrait',
    width: 1280,
    height: 1920,
  },
  {
    id: '4:3-1600',
    ratioLabel: '4:3',
    labelAr: 'لوحة كلاسيكية',
    labelEn: '4:3 Editorial',
    width: 1600,
    height: 1200,
  },
];

export const SAMPLE_PROMPTS_AR = [
  'قصر مستقبلي منحوت من الرخام الأسود والذهب السائل وسط صحراء تحت ضوء القمر',
  'زجاجة عطر ملكية من الكريستال والذهب على صخرة بركانية مع رذاذ ماء مضيء',
  'ساعة ميكانيكية فاخرة تطفو في الفضاء مع تروس ذهبية وإضاءة سينمائية درامية',
  'سيارة رياضية كهربائية سوداء غير لامعة داخل صالة عرض من الرخام والإضاءة الذهبية',
];
