import Image from "next/image";

const LOGO_SIZE_PX = 24;

export const LogoIcon = () => (
  <Image
    alt=""
    aria-hidden
    height={LOGO_SIZE_PX}
    src="/logo/03-swith-symbol.svg"
    width={LOGO_SIZE_PX}
  />
);
