import Image from 'next/image';

export function NunAdventureLogo() {
  return (
    <span className="relative block h-[72px] w-[126px] shrink-0 overflow-hidden bg-black">
      <Image
        src="/LogoNun.jpeg"
        alt="Logo NUN ADVENTURE"
        width={176}
        height={176}
        className="absolute left-[-22px] top-[-39px] h-[176px] w-[176px] max-w-none"
      />
    </span>
  );
}
