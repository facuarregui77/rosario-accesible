// Entrada al panel del equipo (solo se abre desde la dirección /panel; el público no la ve).
// Sin contraseña: se escribe el mail y llega un enlace para entrar. Solo funciona con los mails que el dueño
// agregó en "Equipo".
import { useRef, useState } from "react";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { X, ShieldCheck, MailCheck } from "lucide-react";
import * as db from "../db";

export default function LoginModal({ onClose }) {
  const dialogRef = useRef(null);
  useFocusTrap(dialogRef);
  const [email, setEmail] = useState("");
  const [estado, setEstado] = useState("");   // "" | "enviando" | "enviado" | "no-habilitado" | "error"
  const [detalle, setDetalle] = useState("");
  const enviar = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return;
    setEstado("enviando");
    const r = await db.enviarEnlace(email);
    if (r.noHabilitado) setEstado("no-habilitado");
    else if (r.error) {
      setEstado("error");
      setDetalle(/rate|limit|seconds/i.test(r.error.message || "") ? "Se pidieron muchos enlaces seguidos. Esperá unos minutos y probá de nuevo." : "No se pudo mandar el enlace. Probá de nuevo en un rato.");
    } else setEstado("enviado");
  };
  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div ref={dialogRef} tabIndex={-1} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Panel del equipo" className="w-full max-w-sm bg-white rounded-2xl border border-sky-200 shadow-2xl overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-sky-400 via-sky-300 to-orange-400" />
        <div className="p-5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2"><ShieldCheck size={18} className="text-sky-600" /> Panel del equipo</h2>
            <button onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-slate-100"><X size={20} /></button>
          </div>
          {estado === "enviado" ? (
            <div className="text-sm text-slate-700 space-y-2">
              <p className="flex items-start gap-2"><MailCheck size={18} className="text-emerald-600 shrink-0 mt-0.5" /> <span>Listo. Te mandamos un enlace a <b>{email.trim()}</b>.</span></p>
              <p>Abrí el mail y tocá el enlace <b>desde este mismo dispositivo</b>: vas a entrar directo al panel. Si no lo ves, mirá en Spam o Promociones.</p>
            </div>
          ) : (
            <>
              <p className="text-sm text-slate-600 mb-3">Escribí tu mail y te mandamos un enlace para entrar. No hace falta contraseña.</p>
              <input value={email} onChange={(e) => { setEmail(e.target.value); if (estado) setEstado(""); }} type="email" placeholder="tu@mail.com" aria-label="Email" autoComplete="email" autoFocus
                onKeyDown={(e) => e.key === "Enter" && enviar()}
                className="w-full mb-2 px-3 py-2 rounded-lg bg-white border border-slate-200 text-sm text-slate-800 outline-none focus:border-sky-600" />
              {estado === "no-habilitado" && <p className="text-xs text-rose-600 mb-2">Ese mail no está en el equipo. Pedile al dueño del mapa que te agregue.</p>}
              {estado === "error" && <p className="text-xs text-rose-600 mb-2">{detalle}</p>}
              <button onClick={enviar} disabled={estado === "enviando" || !/^\S+@\S+\.\S+$/.test(email.trim())}
                className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium transition">
                {estado === "enviando" ? "Enviando…" : "Enviarme el enlace"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
