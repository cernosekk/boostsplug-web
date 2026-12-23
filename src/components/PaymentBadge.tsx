import { paymentLabel } from '../format';
import { FALLBACK_METHODS, getPaymentIcon } from '../payments';
import { useSettings } from '../settings';

interface PaymentBadgeProps {
  method: string;
  className?: string;
  labelOverride?: string;
  iconOverride?: string;
  iconOnly?: boolean;
}

export function PaymentBadge({ method, className = '', labelOverride, iconOverride, iconOnly = false }: PaymentBadgeProps) {
  const { settings } = useSettings();
  const configured = settings?.payments.find((item) => item.id === method);
  const fallback = FALLBACK_METHODS[method];
  const iconId = iconOverride ?? configured?.icon ?? fallback?.icon ?? (getPaymentIcon(method) ? method : 'manual');
  const label = labelOverride ?? configured?.label ?? fallback?.label ?? paymentLabel(method);
  const def = getPaymentIcon(iconId) ?? getPaymentIcon('manual')!;
  const CustomIcon = def.Icon;
  const brandSize = def.brandSize ?? 16;
  return (
    <span
      className={`pay-badge tone-${def.tone}${iconOnly ? ' pay-badge-icon' : ''}${className ? ` ${className}` : ''}`}
      title={iconOnly ? label : undefined}
      aria-label={iconOnly ? label : undefined}
      role={iconOnly ? 'img' : undefined}
    >
      <span className="pay-badge-ico">
        {def.brand ? (
          <img
            src={def.brand}
            alt=""
            width={brandSize}
            height={brandSize}
            style={{ width: brandSize, height: brandSize }}
          />
        ) : CustomIcon ? (
          <CustomIcon size={12} />
        ) : null}
      </span>
      {iconOnly ? null : <span>{label}</span>}
    </span>
  );
}
