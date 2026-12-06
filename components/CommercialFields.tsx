"use client";

export type CommercialForm = {
  plan: "correo" | "correo-web" | "otro";
  price: string;
  renewalPrice: string;
  includes: string;
  startDate: string;
  renewalDate: string;
  contactName: string;
  contactPhone: string;
  notes: string;
};

const DEFAULT_INCLUDES: Record<CommercialForm["plan"], string> = {
  correo: "Dominio .com por un año, hasta 5 correos corporativos, configuración antispam y soporte.",
  "correo-web":
    "Dominio .com por un año, hasta 5 correos corporativos, web one-page con hosting, configuración antispam y soporte.",
  otro: "",
};

function todayLima(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Lima" });
}

export function plusOneYear(d: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return "";
  const [y, m, day] = d.split("-").map(Number);
  const next = new Date(Date.UTC(y + 1, m - 1, day));
  if (next.getUTCMonth() !== m - 1) next.setUTCDate(0);
  return next.toISOString().slice(0, 10);
}

export function emptyCommercial(): CommercialForm {
  const start = todayLima();
  return {
    plan: "correo",
    price: "",
    renewalPrice: "",
    includes: DEFAULT_INCLUDES.correo,
    startDate: start,
    renewalDate: plusOneYear(start),
    contactName: "",
    contactPhone: "",
    notes: "",
  };
}

/** Campos de paquete, precios, fechas, contacto y notas, usados al crear y al editar un cliente. */
export default function CommercialFields({
  idPrefix,
  value,
  onChange,
}: {
  idPrefix: string;
  value: CommercialForm;
  onChange: (v: CommercialForm) => void;
}) {
  const set = (patch: Partial<CommercialForm>) => onChange({ ...value, ...patch });
  const id = (s: string) => `${idPrefix}-${s}`;

  function changePlan(plan: CommercialForm["plan"]) {
    // Si el texto de "incluye" es el predeterminado o está vacío, se reemplaza por el del paquete nuevo.
    const isDefault = !value.includes.trim() || Object.values(DEFAULT_INCLUDES).includes(value.includes);
    set({ plan, includes: isDefault ? DEFAULT_INCLUDES[plan] : value.includes });
  }

  function changeStart(startDate: string) {
    // La renovación sigue a la fecha de alta mientras no se haya cambiado a mano.
    const followsStart = value.renewalDate === plusOneYear(value.startDate) || !value.renewalDate;
    set({ startDate, renewalDate: followsStart ? plusOneYear(startDate) : value.renewalDate });
  }

  return (
    <div className="stack">
      <div className="grid3">
        <div>
          <label htmlFor={id("plan")}>Paquete</label>
          <select id={id("plan")} className="plain" value={value.plan}
            onChange={(e) => changePlan(e.target.value as CommercialForm["plan"])}>
            <option value="correo">Correo</option>
            <option value="correo-web">Correo + Web</option>
            <option value="otro">Otro</option>
          </select>
        </div>
        <div>
          <label htmlFor={id("price")}>Precio pagado (S/)</label>
          <input id={id("price")} className="plain" inputMode="decimal" value={value.price}
            onChange={(e) => set({ price: e.target.value })} placeholder="269" />
        </div>
        <div>
          <label htmlFor={id("renewal-price")}>Precio de renovación (S/)</label>
          <input id={id("renewal-price")} className="plain" inputMode="decimal" value={value.renewalPrice}
            onChange={(e) => set({ renewalPrice: e.target.value })} placeholder="399" />
        </div>
      </div>
      <div>
        <label htmlFor={id("includes")}>Qué incluye</label>
        <textarea id={id("includes")} className="plain" rows={2} value={value.includes}
          onChange={(e) => set({ includes: e.target.value })} />
      </div>
      <div className="grid2">
        <div>
          <label htmlFor={id("start")}>Fecha de alta</label>
          <input id={id("start")} className="plain" type="date" value={value.startDate}
            onChange={(e) => changeStart(e.target.value)} />
        </div>
        <div>
          <label htmlFor={id("renewal")}>Fecha de renovación</label>
          <input id={id("renewal")} className="plain" type="date" value={value.renewalDate}
            onChange={(e) => set({ renewalDate: e.target.value })} />
        </div>
      </div>
      <div className="grid2">
        <div>
          <label htmlFor={id("contact")}>Contacto</label>
          <input id={id("contact")} className="plain" value={value.contactName}
            onChange={(e) => set({ contactName: e.target.value })} placeholder="Nombre de la persona" />
        </div>
        <div>
          <label htmlFor={id("phone")}>WhatsApp o teléfono</label>
          <input id={id("phone")} className="plain" value={value.contactPhone}
            onChange={(e) => set({ contactPhone: e.target.value })} placeholder="+51 9…" />
        </div>
      </div>
      <div>
        <label htmlFor={id("notes")}>Notas</label>
        <textarea id={id("notes")} className="plain" rows={3} value={value.notes}
          onChange={(e) => set({ notes: e.target.value })} placeholder="Acuerdos, pendientes, cómo llegó el cliente…" />
      </div>
    </div>
  );
}
