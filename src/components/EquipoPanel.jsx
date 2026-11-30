// "Equipo": el dueño agrega o saca colaboradores. Cada colaborador entra a access-app-rosario.vercel.app/panel
// con su mail (le llega un enlace, sin contraseña) y tiene las mismas herramientas del panel.
import { useEffect, useRef, useState } from "react";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { X, Users, Trash2, UserPlus, Crown } from "lucide-react";
import * as db from "../db";

export default function EquipoPanel({ onClose, miMail }) {
  const dialogRef = useRef(null);
  useFocusTrap(dialogRef);
  const [lista, setLista] = useState([]);
  const [email, setEmail] = useState("");
  const [nombre, setNombre] = useState("");
  const [aviso, setAviso] = useState("");
  const cargar = async () => { const { data } = await db.listarColaboradores(); setLista(data); };
  useEffect(() => { cargar(); }, []);
  const agregar = async () => {
    const mail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(mail)) { setAviso("Escribí un mail válido."); return; }
    if (lista.some((c) => c.email === mail)) { setAviso("Ese mail ya está en el equipo."); return; }
    const { error } = await db.agregarColaborador(mail, nombre);
    if (error) { setAviso("No se pudo agregar. Probá de nuevo."); return; }
    setEmail(""); setNombre(""); setAviso(`Listo: ${mail} ya puede entrar en $access-app-rosario.vercel.app/panel con su mail.`);
    cargar();
  };
  const sacar = async (c) => {
    if (!window.confirm(`¿Sacar a ${c.nombre || c.email} del equipo? Ya no va a poder entrar al panel.`)) return;
    await db.sacarColaborador(c.email); setAviso(""); cargar();
  };
  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div ref={dialogRef} tabIndex={-1} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Equipo"
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-sky-200 shadow-2xl">
        <div className="h-1.5 bg-gradient-to-r from-sky-400 via-sky-300 to-orange-400" />
        <div className="p-5">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2"><Users size={19} className="text-sky-600" /> Equipo</h2>
            <button onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-slate-100"><X size={20} /></button>
          </div>
          <p className="text-xs text-slate-600 mb-3">Las personas de esta lista entran en <b>access-app-rosario.vercel.app/panel</b> con su mail (les llega un enlace, sin contraseña) y pueden relevar, moderar sugerencias y agregar lugares.</p>

          <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl mb-4">
            {lista.map((c) => (
              <li key={c.email} className="flex items-center gap-2 px-3 py-2">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-slate-800 truncate flex items-center gap-1.5">
                    {c.rol === "dueño" && <Crown size={13} className="text-amber-500 shrink-0" />}{c.nombre || c.email}{c.email === miMail && <span className="text-xs font-normal text-slate-500">(vos)</span>}
                  </div>
                  {c.nombre && <div className="text-xs text-slate-500 truncate">{c.email}</div>}
                </div>
                <span className="text-[11px] text-slate-500">{c.rol === "dueño" ? "Dueño" : "Colaborador"}</span>
                {c.rol !== "dueño" && (
                  <button onClick={() => sacar(c)} aria-label={`Sacar a ${c.nombre || c.email}`} title="Sacar del equipo" className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 size={15} /></button>
                )}
              </li>
            ))}
            {lista.length === 0 && <li className="px-3 py-3 text-sm text-slate-500 italic">Cargando…</li>}
          </ul>

          <p className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5"><UserPlus size={15} className="text-emerald-600" /> Agregar a alguien</p>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre (opcional)" aria-label="Nombre" maxLength={60}
            className="w-full mb-2 px-3 py-2 rounded-lg border border-slate-200 text-sm outline-none focus:border-sky-600" />
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="Mail" aria-label="Mail del colaborador"
            onKeyDown={(e) => e.key === "Enter" && agregar()}
            className="w-full mb-2 px-3 py-2 rounded-lg border border-slate-200 text-sm outline-none focus:border-sky-600" />
          {aviso && <p className="text-xs text-slate-700 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1.5 mb-2">{aviso}</p>}
          <button onClick={agregar} className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition">Agregar al equipo</button>
        </div>
      </div>
    </div>
  );
}
