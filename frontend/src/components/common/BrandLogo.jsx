const SIZE_CLASSES = {
  sm: "h-8 sm:h-9",
  md: "h-10 sm:h-11",
  lg: "h-12 sm:h-14",
  hero: "h-12 sm:h-14 lg:h-16",
};

const BrandLogo = ({
  dark = false,
  surface = "light",
  size = "md",
  className = "",
}) => {
  const heightClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const onDarkSurface = surface === "dark" || dark;

  const imgElement = (
    <img
      src="/branding/pressora-logo.webp"
      alt="PRESSORA — Global News Network"
      width={1024}
      height={341}
      loading="eager"
      decoding="async"
      draggable={false}
      className={`block ${heightClass} w-auto max-w-full object-contain select-none ${className}`.trim()}
    />
  );

  if (onDarkSurface) {
    return (
      <span className="inline-flex items-center rounded-xl bg-white px-3.5 py-2 shadow-sm ring-1 ring-white/20">
        {imgElement}
      </span>
    );
  }

  return <span className="inline-flex items-center">{imgElement}</span>;
};

export default BrandLogo;
