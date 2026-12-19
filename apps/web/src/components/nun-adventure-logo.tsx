import Image from 'next/image';
import logoNun from '../../LogoNun.jpeg';

export function NunAdventureLogo() {
  return (
    <span className="relative block h-[72px] w-[126px] shrink-0 overflow-hidden bg-black">
      <Image
        src={logoNun}
        alt="Logo NUN ADVENTURE"
        className="absolute left-[-22px] top-[-39px] h-[176px] w-[176px] max-w-none"
      />
    </span>
  );
}
