import hualyLogo from "./assets/hualy.png";
import hualyWhiteLogo from "./assets/hualy-white.png";

export function BrandLogo({
  variant = "color",
  product = "Score",
}: {
  variant?: "color" | "inverse" | "white";
  product?: "Score" | "Match";
}) {
  return (
    <span className="hs-logo" role="img" aria-label={`Hualy ${product}`}>
      <span
        className="hs-logo-art"
        data-white={variant === "white" || undefined}
        aria-hidden="true"
      >
        {variant === "white" ? (
          <img src={hualyWhiteLogo} width={1200} height={628} alt="" />
        ) : (
          <img src={hualyLogo} width={901} height={216} alt="" />
        )}
        {variant === "inverse" && (
          <img
            className="hs-logo-light-letters"
            src={hualyLogo}
            width={901}
            height={216}
            alt=""
          />
        )}
      </span>
      <span className="hs-logo-product" aria-hidden="true">
        {product}
      </span>
    </span>
  );
}

export function BrandIcon({ size }: { size: number }) {
  return <img src="/favicon.svg" alt="" width={size} height={size} />;
}
