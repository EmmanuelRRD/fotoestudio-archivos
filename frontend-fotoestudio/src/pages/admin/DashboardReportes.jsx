import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";

const API_URL_GEN = import.meta.env.VITE_API_URL;

const swalConfig = {
  background: "#18181b",
  color: "#f4f4f5",
  confirmButtonColor: "#2563eb",
  customClass: {
    popup: "border border-zinc-800 rounded-3xl",
    confirmButton: "rounded-xl font-bold px-4 py-2",
  },
};

const dinero = (n) =>
  Number(n || 0).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
  });

const nombreMes = (mes) => {
  // mes llega como "2026-12"
  const fecha = new Date(`${mes}-01T00:00:00`);
  if (Number.isNaN(fecha.getTime())) return mes;
  return fecha.toLocaleDateString("es-MX", { month: "long", year: "numeric" });
};

// Tabla con barra proporcional: sirve para meses, paquetes y fotógrafos
const TablaDesglose = ({ titulo, filas, etiqueta }) => {
  const maximo = Math.max(...filas.map((f) => f.total), 1);

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-xl">
      <div className="px-6 py-4 border-b border-zinc-800 bg-zinc-950/60">
        <h4 className="text-sm font-bold text-zinc-300">{titulo}</h4>
      </div>
      {filas.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm text-zinc-500 italic">
          Sin datos en este periodo.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-800/50">
          {filas.map((fila, i) => (
            <li key={i} className="px-6 py-3 space-y-2">
              <div className="flex justify-between items-baseline gap-3 text-sm">
                <span className="font-bold text-white truncate">
                  {etiqueta(fila)}
                </span>
                <span className="text-xs text-zinc-400 shrink-0">
                  {fila.total} {fila.total === 1 ? "cita" : "citas"} ·{" "}
                  {dinero(fila.ingresos)}
                </span>
              </div>
              <div className="h-1.5 bg-zinc-950 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full"
                  style={{ width: `${(fila.total / maximo) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const DashboardReportes = () => {
  const navigate = useNavigate();
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [descargando, setDescargando] = useState(false);
  const [error, setError] = useState(null);

  const getHeaders = () => {
    const token = localStorage.getItem("access_token");
    return { Authorization: `Bearer ${token}` };
  };

  const armarParametros = () => {
    const params = new URLSearchParams();
    if (desde) params.append("desde", desde);
    if (hasta) params.append("hasta", hasta);
    const texto = params.toString();
    return texto ? `?${texto}` : "";
  };

  const sesionVencida = () => {
    Swal.fire({
      ...swalConfig,
      title: "¡Sesión vencida!",
      text: "Tu sesión ha expirado. Por favor, inicia sesión de nuevo.",
      icon: "warning",
      confirmButtonText: "Ir al Login",
      allowOutsideClick: false,
      allowEscapeKey: false,
    }).then((result) => {
      if (result.isConfirmed) {
        localStorage.clear();
        navigate("/login");
      }
    });
  };

  const cargarMetricas = async () => {
    if (desde && hasta && desde > hasta) {
      setError("La fecha inicial no puede ser posterior a la final.");
      return;
    }

    setCargando(true);
    setError(null);
    try {
      const res = await fetch(
        `${API_URL_GEN}/api/citas/metricas/${armarParametros()}`,
        { headers: getHeaders() },
      );

      if (res.status === 401) {
        sesionVencida();
        return;
      }
      if (res.status === 403) {
        setError("Solo los administradores pueden ver los reportes.");
        return;
      }
      if (!res.ok) {
        throw new Error(`El servidor respondió con el código ${res.status}.`);
      }

      setDatos(await res.json());
    } catch (err) {
      setError(err.message || "No se pudo conectar con el servidor.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarMetricas();
  }, []);

  // El enlace directo no manda el token JWT, por eso se descarga con fetch y se arma el archivo en el navegador
  const descargarCSV = async () => {
    setDescargando(true);
    try {
      const res = await fetch(
        `${API_URL_GEN}/api/citas/exportar-csv/${armarParametros()}`,
        { headers: getHeaders() },
      );

      if (res.status === 401) {
        sesionVencida();
        return;
      }
      if (!res.ok) {
        throw new Error(
          `No se pudo generar el reporte (código ${res.status}).`,
        );
      }

      const disposicion = res.headers.get("Content-Disposition") || "";
      const coincidencia = disposicion.match(/filename="?([^";]+)"?/);
      const nombreArchivo = coincidencia
        ? coincidencia[1]
        : "reporte_citas.csv";

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = nombreArchivo;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      Swal.fire({
        ...swalConfig,
        icon: "error",
        title: "No se pudo descargar",
        text: err.message || "Inténtalo de nuevo en unos segundos.",
      });
    } finally {
      setDescargando(false);
    }
  };

  const limpiarFiltros = () => {
    setDesde("");
    setHasta("");
    // Se espera un instante para que el estado se vacíe antes de volver a consultar
    setTimeout(() => cargarMetricas(), 0);
  };

  const sinCitas = datos && datos.total_citas === 0;

  return (
    <div className="space-y-6">
      {/* Encabezado y filtros */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-zinc-900 p-6 border border-zinc-800 rounded-3xl">
        <div>
          <h3 className="text-2xl font-black text-white">
            📈 Reportes de citas
          </h3>
          <p className="text-xs text-zinc-400 mt-1">
            Ingresos, pagos y carga de trabajo del estudio. Descarga el detalle
            para abrirlo en Excel.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-end gap-3 w-full lg:w-auto">
          <div className="w-full sm:w-40">
            <label className="block text-xs font-bold text-zinc-400 mb-1">
              Desde
            </label>
            <input
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-600"
            />
          </div>
          <div className="w-full sm:w-40">
            <label className="block text-xs font-bold text-zinc-400 mb-1">
              Hasta
            </label>
            <input
              type="date"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-blue-600"
            />
          </div>
          <button
            type="button"
            onClick={cargarMetricas}
            disabled={cargando}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {cargando ? "Consultando..." : "Aplicar"}
          </button>
          {(desde || hasta) && (
            <button
              type="button"
              onClick={limpiarFiltros}
              className="px-4 py-2.5 bg-zinc-800 border border-zinc-700 text-zinc-300 text-sm font-bold rounded-xl hover:bg-zinc-700 transition-colors cursor-pointer"
            >
              Quitar filtros
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-900/30 border border-red-500 rounded-xl text-red-200 text-sm">
          ⚠️ {error}
        </div>
      )}

      {datos && (
        <>
          {/* Resumen */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-zinc-900 border border-zinc-800 p-5 rounded-2xl shadow-xl">
              <span className="text-2xl">📅</span>
              <p className="text-2xl font-mono font-black text-white mt-4">
                {datos.total_citas} {datos.total_citas === 1 ? "cita" : "citas"}
              </p>
              <p className="text-xs text-zinc-500 mt-1 font-medium">
                {datos.pagadas} pagadas · {datos.pendientes} con saldo pendiente
              </p>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 p-5 rounded-2xl shadow-xl">
              <span className="text-2xl">🧾</span>
              <p className="text-2xl font-mono font-black text-white mt-4">
                {dinero(datos.ingresos_esperados)}
              </p>
              <p className="text-xs text-zinc-500 mt-1 font-medium">
                Ingresos esperados por todas las citas
              </p>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 p-5 rounded-2xl shadow-xl">
              <span className="text-2xl">💵</span>
              <p className="text-2xl font-mono font-black text-green-400 mt-4">
                {dinero(datos.cobrado)}
              </p>
              <p className="text-xs text-zinc-500 mt-1 font-medium">
                Cobrado hasta hoy en abonos y pagos
              </p>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 p-5 rounded-2xl shadow-xl">
              <span className="text-2xl">⏳</span>
              <p
                className={`text-2xl font-mono font-black mt-4 ${datos.saldo_pendiente > 0 ? "text-orange-400" : "text-white"}`}
              >
                {dinero(datos.saldo_pendiente)}
              </p>
              <p className="text-xs text-zinc-500 mt-1 font-medium">
                Saldo por cobrar a los clientes
              </p>
            </div>
          </div>

          {sinCitas ? (
            <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-10 text-center">
              <p className="text-zinc-300 font-bold">
                No hay citas en este periodo
              </p>
              <p className="text-sm text-zinc-500 mt-1">
                Cambia las fechas o quita los filtros para ver más resultados.
              </p>
            </div>
          ) : (
            <>
              {/* Descarga */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-zinc-900 border border-zinc-800 p-5 rounded-2xl">
                <div>
                  <p className="font-bold text-white text-sm">
                    Reporte detallado en CSV
                  </p>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Una fila por cita, con cliente, paquete, fotógrafo, fecha,
                    montos y estado de pago.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={descargarCSV}
                  disabled={descargando}
                  className="px-5 py-3 bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold rounded-xl shadow-lg shadow-blue-950/20 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                >
                  {descargando
                    ? "Generando archivo..."
                    : "⬇️ Descargar reporte"}
                </button>
              </div>

              {/* Desgloses */}
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                <TablaDesglose
                  titulo="Citas por mes"
                  filas={datos.por_mes || []}
                  etiqueta={(f) => nombreMes(f.mes)}
                />
                <TablaDesglose
                  titulo="Citas por paquete"
                  filas={datos.por_paquete || []}
                  etiqueta={(f) => f.nombre}
                />
                <TablaDesglose
                  titulo="Citas por fotógrafo"
                  filas={datos.por_fotografo || []}
                  etiqueta={(f) => f.nombre}
                />
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
};

export default DashboardReportes;
