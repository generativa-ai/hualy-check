import hualyLogo from "./assets/hualy.png";

export function BrandLogo({
  dark = false,
  product = "Score",
}: {
  dark?: boolean;
  product?: "Score" | "Match";
}) {
  return (
    <span className="hs-logo" role="img" aria-label={`Hualy ${product}`}>
      <span className="hs-logo-art" aria-hidden="true">
        <img src={hualyLogo} width={901} height={216} alt="" />
        {dark && (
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
