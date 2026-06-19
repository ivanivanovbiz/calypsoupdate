import { useEffect, useState } from "react";

export type CheckoutFlowConfig = {
  title?: string;
  subtitle?: string;
  instructions?: string[];
  showQr?: boolean;
  showInstructions?: boolean;
  showMethodBadge?: boolean;
  accentTheme?: "green" | "blue" | "red" | "yellow";
  deeplinkBank?: string;
  timerSeconds?: number;
  blocks?: Array<{ id: string; enabled?: boolean }>;
  texts?: {
    amountLabel?: string;
    timerLabel?: string;
    warningText?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    instructionsTitle?: string;
    deeplinkLabel?: string;
    methodBadgeLabel?: string;
    infoPrimaryLabel?: string;
    infoBankLabel?: string;
    infoRecipientLabel?: string;
    infoAmountLabel?: string;
    infoPaymentIdLabel?: string;
  };
};

export type CheckoutMethodConfig = {
  id: string;
  label?: string;
  enabled?: boolean;
  flow?: string;
  match?: string[];
  language?: string;
  timerSeconds?: number;
};

export type CheckoutConfig = {
  timerSeconds?: number;
  warningText?: string;
  pendingDescription?: string;
  methods?: CheckoutMethodConfig[];
  flows?: Record<string, CheckoutFlowConfig>;
  geoGroups?: Array<{ id: string; label?: string; methods?: string[] }>;
};

export type CheckoutConfigEnv = "draft" | "published";

function getConfigEnv(): CheckoutConfigEnv {
  if (typeof window === "undefined") return "published";
  const host = window.location.hostname;
  if (host.includes("checkout-test") || host.includes("localhost") || host.includes("127.0.0.1")) {
    return "draft";
  }
  return "published";
}

export function matchMethodConfig(
  method: string | undefined | null,
  methods: CheckoutMethodConfig[] | undefined
): CheckoutMethodConfig | null {
  if (!method || !methods || methods.length === 0) return null;
  const value = method.trim().toLowerCase();
  for (const cfg of methods) {
    const patterns = cfg.match || [];
    for (const raw of patterns) {
      const pattern = String(raw || "").trim().toLowerCase();
      if (!pattern) continue;
      if (pattern.endsWith("*")) {
        const prefix = pattern.slice(0, -1);
        if (value.startsWith(prefix)) return cfg;
      } else if (value === pattern) {
        return cfg;
      }
    }
  }
  return null;
}

export function useCheckoutConfig() {
  const [config, setConfig] = useState<CheckoutConfig | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const env = getConfigEnv();
    const url = `/api/config?env=${env}`;
    const controller = new AbortController();

    fetch(url, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        setConfig(data?.config ?? null);
        setLoading(false);
      })
      .catch(() => {
        setConfig(null);
        setLoading(false);
      });

    return () => controller.abort();
  }, []);

  return { config, loading };
}
