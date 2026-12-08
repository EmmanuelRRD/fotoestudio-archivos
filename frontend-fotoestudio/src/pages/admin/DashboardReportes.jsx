import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";

const API_URL_GEN = import.meta.env.VITE_API_URL;

const API_CITAS = `${API_URL_GEN}/api/citas/`;
const API_PAQUETES = `${API_URL_GEN}/api/paquetes-fotografo/`;
const API_FOTOGRAFOS = `${API_URL_GEN}/api/fotografosds/`;
const API_CLIENTES = `${API_URL_GEN}/api/clientesds/`;

const moneda = (n) =>
  new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 2,
  }).format(Number(n) || 0);

const nombreMes = (clave) => {
  const [anio, mes] = clave.split("-");
  const texto = new Date(Number(anio), Number(mes) - 1, 1).toLocaleDateString(
    "es-MX",
    { month: "short", year: "numeric" },
  );
  return texto.replace(".", "");
};

function DashboardReportes() {
  const navigate = useNavigate();

  // --- DATOS CRUDOS ---
  const [citas, setCitas] = useState([]);
  const [paquetes, setPaquetes] = useState([]);
  const [fotografos, setFotografos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  // --- FILTROS ---
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [filtroFotografo, setFiltroFotografo] = useState("");
  const [filtroPaquete, setFiltroPaquete] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("todos"); // todos | liquidado | pendiente

  const getHeaders = () => {
    const token = localStorage.getItem("access_token");
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  };

  const sesionVencida = () => {
    Swal.fire({
      title: "¡Sesión vencida!",
      text: "Tu sesión ha expirado. Por favor, inicia sesión de nuevo.",
      icon: "warning",
      background: "#000000",
      color: "#ffffff",
      confirmButtonText: "Ir al Login",
      confirmButtonColor: "#dc3545",
      allowOutsideClick: false,
      allowEscapeKey: false,
    }).then((result) => {
      if (result.isConfirmed) {
        localStorage.clear();
        navigate("/login");
      }
    });
  };

  // Recorre TODAS las páginas de un endpoint paginado (DRF: results + next)
  const traerTodo = async (urlInicial) => {
    let acumulado = [];
    let siguiente = urlInicial;
    let guardia = 0;

    while (siguiente && guardia < 200) {
      const res = await fetch(siguiente, {
        method: "GET",
        headers: getHeaders(),
      });
      if (res.status === 401) throw new Error("401");
      if (!res.ok) throw new Error(`Error ${res.status} en ${siguiente}`);

      const data = await res.json();
      if (Array.isArray(data)) return [...acumulado, ...data];

      acumulado = acumulado.concat(data.results || []);

      // Se reconstruye la URL con el host de la API por si el backend
      // devuelve "next" con otro protocolo/host (proxy, http vs https)
      if (data.next) {
        const u = new URL(data.next);
        siguiente = `${API_URL_GEN}${u.pathname}${u.search}`;
      } else {
        siguiente = null;
      }
      guardia++;
    }
    return acumulado;
  };

  const cargarDatos = async () => {
    setCargando(true);
    setError(null);
    try {
      const [dCitas, dPaq, dFoto, dCli] = await Promise.all([
        traerTodo(API_CITAS),
        traerTodo(API_PAQUETES),
        traerTodo(API_FOTOGRAFOS),
        traerTodo(API_CLIENTES),
      ]);
      setCitas(dCitas);
      setPaquetes(dPaq);
      setFotografos(dFoto);
      setClientes(dCli);
    } catch (err) {
      if (err.message === "401") {
        sesionVencida();
      } else {
        setError(err.message || "No se pudieron cargar los datos del reporte.");
      }
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- HELPERS DE NOMBRES ---
  const nombrePaquete = (id) =>
    paquetes.find((p) => p.id === id)?.nombre || `Paquete #${id}`;

  const nombreFotografo = (id) => {
    if (!id) return "Sin asignar";
    const f = fotografos.find((x) => x.id === id);
    if (!f) return `Fotógrafo #${id}`;
    return `${f.first_name} ${f.last_name}`.trim() || f.username;
  };

  const nombreCliente = (cita) => {
    if (cita.cliente_nombre) return cita.cliente_nombre;
    const c = clientes.find((x) => x.id === cita.cliente);
    if (c) return `${c.first_name} ${c.last_name}`.trim() || c.username;
    return `Cliente #${cita.cliente}`;
  };

  // --- CITAS FILTRADAS ---
  const citasFiltradas = useMemo(() => {
    const dDesde = desde ? new Date(`${desde}T00:00:00`) : null;
    const dHasta = hasta ? new Date(`${hasta}T23:59:59`) : null;

    return citas.filter((c) => {
      if (dDesde || dHasta) {
        if (!c.fecha_cita) return false;
        const f = new Date(c.fecha_cita);
        if (dDesde && f < dDesde) return false;
        if (dHasta && f > dHasta) return false;
      }
      if (filtroFotografo === "sin") {
        if (c.fotografo) return false;
      } else if (filtroFotografo && String(c.fotografo) !== filtroFotografo) {
        return false;
      }
      if (filtroPaquete && String(c.paquete) !== filtroPaquete) return false;
      if (filtroEstado === "liquidado" && !c.pagado) return false;
      if (filtroEstado === "pendiente" && c.pagado) return false;
      return true;
    });
  }, [citas, desde, hasta, filtroFotografo, filtroPaquete, filtroEstado]);

  // --- MÉTRICAS Y AGRUPACIONES ---
  const reporte = useMemo(() => {
    const total = citasFiltradas.length;
    const ingresos = citasFiltradas.reduce(
      (s, c) => s + (parseFloat(c.precio_total) || 0),
      0,
    );
    const cobrado = citasFiltradas.reduce(
      (s, c) => s + (parseFloat(c.abono) || 0),
      0,
    );
    const porCobrar = Math.max(ingresos - cobrado, 0);
    const liquidadas = citasFiltradas.filter((c) => c.pagado).length;
    const pendientes = total - liquidadas;
    const ticket = total > 0 ? ingresos / total : 0;
    const pctCobrado = ingresos > 0 ? (cobrado / ingresos) * 100 : 0;

    const agrupar = (claveFn, etiquetaFn) => {
      const mapa = {};
      citasFiltradas.forEach((c) => {
        const k = claveFn(c);
        if (!mapa[k]) {
          mapa[k] = {
            clave: k,
            etiqueta: etiquetaFn(c, k),
            citas: 0,
            total: 0,
            cobrado: 0,
          };
        }
        mapa[k].citas += 1;
        mapa[k].total += parseFloat(c.precio_total) || 0;
        mapa[k].cobrado += parseFloat(c.abono) || 0;
      });
      return Object.values(mapa);
    };

    const porMes = agrupar(
      (c) => {
        if (!c.fecha_cita) return "0000-00";
        const f = new Date(c.fecha_cita);
        return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}`;
      },
      (_, k) => (k === "0000-00" ? "Sin fecha" : nombreMes(k)),
    ).sort((a, b) => a.clave.localeCompare(b.clave));

    const porPaquete = agrupar(
      (c) => c.paquete,
      (c) => nombrePaquete(c.paquete),
    ).sort((a, b) => b.total - a.total);

    const porFotografo = agrupar(
      (c) => c.fotografo || "sin",
      (c) => nombreFotografo(c.fotografo),
    ).sort((a, b) => b.citas - a.citas);

    const porCliente = agrupar(
      (c) => c.cliente,
      (c) => nombreCliente(c),
    )
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    const cuentasPorCobrar = citasFiltradas
      .filter((c) => !c.pagado)
      .map((c) => ({
        ...c,
        saldo: Math.max(
          (parseFloat(c.precio_total) || 0) - (parseFloat(c.abono) || 0),
          0,
        ),
      }))
      .sort((a, b) => b.saldo - a.saldo);

    return {
      total,
      ingresos,
      cobrado,
      porCobrar,
      liquidadas,
      pendientes,
      ticket,
      pctCobrado,
      porMes,
      porPaquete,
      porFotografo,
      porCliente,
      cuentasPorCobrar,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [citasFiltradas, paquetes, fotografos, clientes]);

  const maxMes = Math.max(...reporte.porMes.map((m) => m.total), 1);
  const maxPaquete = Math.max(...reporte.porPaquete.map((p) => p.total), 1);

  const hayFiltros =
    desde ||
    hasta ||
    filtroFotografo ||
    filtroPaquete ||
    filtroEstado !== "todos";

  const limpiarFiltros = () => {
    setDesde("");
    setHasta("");
    setFiltroFotografo("");
    setFiltroPaquete("");
    setFiltroEstado("todos");
  };

  // --- EXPORTAR CSV (con BOM para que Excel respete los acentos) ---
  const exportarCSV = () => {
    if (citasFiltradas.length === 0) {
      Swal.fire({
        title: "Sin datos",
        text: "No hay citas en el filtro actual para exportar.",
        icon: "info",
        background: "#18181b",
        color: "#f4f4f5",
        confirmButtonColor: "#2563eb",
      });
      return;
    }

    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const encabezados = [
      "Folio",
      "Cliente",
      "Paquete",
      "Fotografo",
      "Fecha",
      "Lugar",
      "Precio total",
      "Abono",
      "Saldo",
      "Estado",
    ];
    const filas = citasFiltradas.map((c) => {
      const saldo = Math.max(
        (parseFloat(c.precio_total) || 0) - (parseFloat(c.abono) || 0),
        0,
      );
      return [
        c.id,
        nombreCliente(c),
        nombrePaquete(c.paquete),
        nombreFotografo(c.fotografo),
        c.fecha_cita ? new Date(c.fecha_cita).toLocaleString("es-MX") : "",
        c.lugar,
        parseFloat(c.precio_total) || 0,
        parseFloat(c.abono) || 0,
        saldo,
        c.pagado ? "Liquidado" : "Pendiente",
      ]
        .map(esc)
        .join(",");
    });

    const csv =
      "\uFEFF" + [encabezados.map(esc).join(","), ...filas].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reporte-citas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // --- ESTILOS REUTILIZABLES ---
  const inputCls =
    "w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-zinc-200 text-sm outline-none focus:border-blue-600 font-medium";
  const labelCls = "block text-xs font-bold text-zinc-400 uppercase mb-1";
  const thCls =
    "px-6 py-4 text-xs font-bold text-zinc-500 uppercase tracking-wider";

  return (
    <div className="space-y-8 text-zinc-100">
      {/* ENCABEZADO */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black text-white tracking-tight">
            📈 Reportes de Citas
          </h2>
          <p className="text-sm text-zinc-400 mt-1">
            Ingresos, anticipos y desempeño del estudio con base en la agenda.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {cargando && (
            <span className="text-xs font-mono bg-zinc-900 border border-zinc-800 text-zinc-400 px-3 py-1.5 rounded-xl animate-pulse">
              Sincronizando BD...
            </span>
          )}
          <button
            onClick={cargarDatos}
            className="px-4 py-2.5 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-300 rounded-xl text-xs font-bold transition cursor-pointer"
          >
            🔄 Actualizar
          </button>
          <button
            onClick={exportarCSV}
            className="px-4 py-2.5 bg-green-600 hover:bg-green-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-green-950/20 transition cursor-pointer"
          >
            ⬇️ Exportar CSV
          </button>
          <button
            onClick={() => window.print()}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-blue-950/20 transition cursor-pointer"
          >
            🖨️ Imprimir
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-900/30 border border-red-500 rounded-xl text-red-200 text-sm">
          ⚠️ {error}
        </div>
      )}

      {/* FILTROS */}
      <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-3xl shadow-xl">
        <div className="flex justify-between items-center mb-4">
          <h4 className="text-lg font-bold text-blue-500">
            🎛️ Filtros del reporte
          </h4>
          {hayFiltros && (
            <button
              onClick={limpiarFiltros}
              className="text-zinc-400 hover:text-white text-xs font-bold bg-zinc-950 border border-zinc-800 px-2.5 py-1 rounded-lg transition cursor-pointer"
            >
              Limpiar
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className={labelCls}>Desde</label>
            <input
              type="date"
              className={inputCls}
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>Hasta</label>
            <input
              type="date"
              className={inputCls}
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>Fotógrafo</label>
            <select
              className={`${inputCls} cursor-pointer`}
              value={filtroFotografo}
              onChange={(e) => setFiltroFotografo(e.target.value)}
            >
              <option value="">Todos</option>
              <option value="sin">Sin asignar</option>
              {fotografos.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.first_name} {f.last_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Paquete</label>
            <select
              className={`${inputCls} cursor-pointer`}
              value={filtroPaquete}
              onChange={(e) => setFiltroPaquete(e.target.value)}
            >
              <option value="">Todos</option>
              {paquetes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Estado de pago</label>
            <select
              className={`${inputCls} cursor-pointer`}
              value={filtroEstado}
              onChange={(e) => setFiltroEstado(e.target.value)}
            >
              <option value="todos">Todos</option>
              <option value="liquidado">Liquidado</option>
              <option value="pendiente">Pendiente</option>
            </select>
          </div>
        </div>
      </div>

      {/* TARJETAS KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-zinc-900 border border-zinc-800 p-5 rounded-2xl shadow-xl">
          <div className="flex justify-between items-center">
            <span className="text-2xl">📅</span>
            <span className="text-[10px] bg-blue-500/10 text-blue-400 px-2 py-0.5 border border-blue-500/20 rounded font-black uppercase font-mono">
              Agenda
            </span>
          </div>
          <p className="text-2xl font-mono font-black text-white mt-4">
            {reporte.total} {reporte.total === 1 ? "Cita" : "Citas"}
          </p>
          <p className="text-xs text-zinc-500 mt-1 font-medium">
            {reporte.liquidadas} liquidadas · {reporte.pendientes} pendientes
          </p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 p-5 rounded-2xl shadow-xl">
          <div className="flex justify-between items-center">
            <span className="text-2xl">💰</span>
            <span className="text-[10px] bg-purple-500/10 text-purple-400 px-2 py-0.5 border border-purple-500/20 rounded font-black uppercase font-mono">
              Ventas
            </span>
          </div>
          <p className="text-2xl font-mono font-black text-white mt-4">
            {moneda(reporte.ingresos)}
          </p>
          <p className="text-xs text-zinc-500 mt-1 font-medium">
            Ticket promedio: {moneda(reporte.ticket)}
          </p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 p-5 rounded-2xl shadow-xl">
          <div className="flex justify-between items-center">
            <span className="text-2xl">✅</span>
            <span className="text-[10px] bg-green-500/10 text-green-400 px-2 py-0.5 border border-green-500/20 rounded font-black uppercase font-mono">
              Cobrado
            </span>
          </div>
          <p className="text-2xl font-mono font-black text-green-400 mt-4">
            {moneda(reporte.cobrado)}
          </p>
          <div className="mt-2 h-1.5 bg-zinc-950 rounded-full overflow-hidden">
            <div
              className="h-full bg-green-500 rounded-full"
              style={{ width: `${Math.min(reporte.pctCobrado, 100)}%` }}
            />
          </div>
          <p className="text-xs text-zinc-500 mt-1 font-medium">
            {reporte.pctCobrado.toFixed(1)}% de lo vendido
          </p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 p-5 rounded-2xl shadow-xl">
          <div className="flex justify-between items-center">
            <span className="text-2xl">⏳</span>
            <span
              className={`text-[10px] px-2 py-0.5 border rounded font-black uppercase font-mono ${reporte.porCobrar > 0 ? "bg-red-500/10 text-red-400 border-red-500/20 animate-pulse" : "bg-green-500/10 text-green-400 border-green-500/20"}`}
            >
              {reporte.porCobrar > 0 ? "Por cobrar" : "Al corriente"}
            </span>
          </div>
          <p
            className={`text-2xl font-mono font-black mt-4 ${reporte.porCobrar > 0 ? "text-red-400" : "text-white"}`}
          >
            {moneda(reporte.porCobrar)}
          </p>
          <p className="text-xs text-zinc-500 mt-1 font-medium">
            Saldo pendiente de liquidar
          </p>
        </div>
      </div>

      {/* INGRESOS POR MES + POR PAQUETE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-3xl shadow-xl">
          <h4 className="text-lg font-bold text-blue-500 mb-1">
            📆 Ingresos por mes
          </h4>
          <p className="text-xs text-zinc-500 mb-5">
            Vendido (azul) contra cobrado (verde)
          </p>

          {reporte.porMes.length === 0 ? (
            <p className="text-center py-10 text-zinc-500 font-medium italic text-sm">
              Sin datos para el periodo seleccionado.
            </p>
          ) : (
            <div className="flex items-end gap-3 h-56 overflow-x-auto pb-2">
              {reporte.porMes.map((m) => (
                <div
                  key={m.clave}
                  className="flex flex-col items-center justify-end h-full min-w-[56px] flex-1"
                  title={`${m.etiqueta}: ${moneda(m.total)} vendido, ${moneda(m.cobrado)} cobrado (${m.citas} citas)`}
                >
                  <span className="text-[10px] font-mono text-zinc-400 mb-1">
                    {moneda(m.total).replace(/\.00$/, "")}
                  </span>
                  <div className="flex items-end gap-1 w-full flex-1 justify-center">
                    <div
                      className="w-1/2 max-w-[22px] bg-blue-600 rounded-t-md"
                      style={{ height: `${(m.total / maxMes) * 100}%` }}
                    />
                    <div
                      className="w-1/2 max-w-[22px] bg-green-500 rounded-t-md"
                      style={{ height: `${(m.cobrado / maxMes) * 100}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-zinc-500 font-bold mt-2 capitalize">
                    {m.etiqueta}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-3xl shadow-xl">
          <h4 className="text-lg font-bold text-blue-500 mb-1">
            🏷️ Ventas por paquete
          </h4>
          <p className="text-xs text-zinc-500 mb-5">
            Ordenados por ingreso generado
          </p>

          {reporte.porPaquete.length === 0 ? (
            <p className="text-center py-10 text-zinc-500 font-medium italic text-sm">
              Sin datos para el periodo seleccionado.
            </p>
          ) : (
            <div className="space-y-4">
              {reporte.porPaquete.map((p) => (
                <div key={p.clave}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-bold text-zinc-200 truncate pr-2">
                      {p.etiqueta}{" "}
                      <span className="text-zinc-500 font-medium">
                        ({p.citas} {p.citas === 1 ? "cita" : "citas"})
                      </span>
                    </span>
                    <span className="font-mono font-bold text-zinc-300">
                      {moneda(p.total)}
                    </span>
                  </div>
                  <div className="h-2.5 bg-zinc-950 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full"
                      style={{ width: `${(p.total / maxPaquete) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* DESEMPEÑO POR FOTÓGRAFO + TOP CLIENTES */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-xl">
          <div className="p-6 pb-4">
            <h4 className="text-lg font-bold text-blue-500">
              📸 Desempeño por fotógrafo
            </h4>
          </div>
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-zinc-950/60 border-y border-zinc-800">
              <tr>
                <th className={thCls}>Fotógrafo</th>
                <th className={`${thCls} text-center`}>Citas</th>
                <th className={`${thCls} text-right`}>Generado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {reporte.porFotografo.length > 0 ? (
                reporte.porFotografo.map((f) => (
                  <tr
                    key={f.clave}
                    className="hover:bg-zinc-800/30 transition-colors"
                  >
                    <td className="px-6 py-3 font-bold text-white">
                      {f.etiqueta}
                    </td>
                    <td className="px-6 py-3 text-center font-mono text-zinc-300">
                      {f.citas}
                    </td>
                    <td className="px-6 py-3 text-right font-mono font-bold text-zinc-300">
                      {moneda(f.total)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="3"
                    className="text-center py-10 text-zinc-500 font-medium italic"
                  >
                    Sin datos para el periodo seleccionado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-xl">
          <div className="p-6 pb-4">
            <h4 className="text-lg font-bold text-blue-500">
              🏆 Top 5 clientes
            </h4>
          </div>
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-zinc-950/60 border-y border-zinc-800">
              <tr>
                <th className={thCls}>Cliente</th>
                <th className={`${thCls} text-center`}>Citas</th>
                <th className={`${thCls} text-right`}>Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {reporte.porCliente.length > 0 ? (
                reporte.porCliente.map((c) => (
                  <tr
                    key={c.clave}
                    className="hover:bg-zinc-800/30 transition-colors"
                  >
                    <td className="px-6 py-3 font-bold text-white">
                      {c.etiqueta}
                    </td>
                    <td className="px-6 py-3 text-center font-mono text-zinc-300">
                      {c.citas}
                    </td>
                    <td className="px-6 py-3 text-right font-mono font-bold text-green-400">
                      {moneda(c.total)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="3"
                    className="text-center py-10 text-zinc-500 font-medium italic"
                  >
                    Sin datos para el periodo seleccionado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CUENTAS POR COBRAR */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-xl">
        <div className="p-6 pb-4 flex justify-between items-center">
          <div>
            <h4 className="text-lg font-bold text-red-400">
              ⏳ Cuentas por cobrar
            </h4>
            <p className="text-xs text-zinc-500 mt-1">
              Citas con saldo pendiente, de mayor a menor adeudo
            </p>
          </div>
          <span className="text-[10px] bg-red-500/10 text-red-400 px-2 py-0.5 border border-red-500/20 rounded font-black uppercase font-mono">
            {reporte.cuentasPorCobrar.length} pendientes
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-zinc-950/60 border-y border-zinc-800">
              <tr>
                <th className={thCls}>Folio</th>
                <th className={thCls}>Cliente / Paquete</th>
                <th className={thCls}>Fecha</th>
                <th className={`${thCls} text-right`}>Total</th>
                <th className={`${thCls} text-right`}>Abono</th>
                <th className={`${thCls} text-right`}>Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {reporte.cuentasPorCobrar.length > 0 ? (
                reporte.cuentasPorCobrar.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-zinc-800/30 transition-colors"
                  >
                    <td className="px-6 py-3 font-mono text-zinc-400">
                      #{c.id}
                    </td>
                    <td className="px-6 py-3">
                      <div className="font-bold text-white">
                        {nombreCliente(c)}
                      </div>
                      <div className="text-blue-400 text-xs font-semibold">
                        {nombrePaquete(c.paquete)}
                      </div>
                    </td>
                    <td className="px-6 py-3 font-mono text-xs text-zinc-400">
                      {c.fecha_cita
                        ? new Date(c.fecha_cita).toLocaleDateString("es-MX")
                        : "Sin fecha"}
                    </td>
                    <td className="px-6 py-3 text-right font-mono text-zinc-300">
                      {moneda(c.precio_total)}
                    </td>
                    <td className="px-6 py-3 text-right font-mono text-green-400">
                      {moneda(c.abono)}
                    </td>
                    <td className="px-6 py-3 text-right font-mono font-black text-red-400">
                      {moneda(c.saldo)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="6"
                    className="text-center py-10 text-zinc-500 font-medium italic"
                  >
                    {cargando
                      ? "Cargando información..."
                      : "No hay cuentas pendientes en este filtro. 🎉"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default DashboardReportes;
