import {useState} from 'react';
import {Store} from 'lucide-react';

interface ShopLogoProps {
  logoDataUrl?: string;
  shopName: string;
  size?: 'sm' | 'md' | 'lg';
}

const DEFAULT_LOGO_SRC = '/src/assets/images/dokan_hisab_logo_1798606274817.jpg';

const SIZE_CLASSES = {
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-16 h-16 rounded-2xl',
};

export function ShopLogo({logoDataUrl, shopName, size = 'md'}: ShopLogoProps) {
  const [imgError, setImgError] = useState(false);
  const src = logoDataUrl || DEFAULT_LOGO_SRC;

  if (imgError) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} bg-blue-700 text-white flex items-center justify-center shrink-0`}
        aria-label={shopName}
      >
        <Store className={size === 'lg' ? 'w-8 h-8' : 'w-5 h-5'} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={shopName}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${SIZE_CLASSES[size]} object-cover shrink-0 border border-slate-200/60 dark:border-slate-700/60 bg-blue-700`}
    />
  );
}
