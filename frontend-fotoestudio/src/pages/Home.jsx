import { useState, useEffect } from "react";
import { Link } from "react-router-dom";

// Ordena por nombre de archivo (1.png, 2.png, ... 10.png) de forma numérica
const cargarAssets = (modulos) =>
  Object.entries(modulos)
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([, url]) => url);

// Home.jsx está en la misma carpeta que assets/
const imagenes = cargarAssets(
  import.meta.glob("./assets/*.{png,jpg,jpeg,webp,PNG,JPG,JPEG,WEBP}", {
    eager: true,
    import: "default",
  }),
);

const videos = cargarAssets(
  import.meta.glob("./assets/*.{mp4,webm,MP4,WEBM}", {
    eager: true,
    import: "default",
  }),
);

// Con HashRouter los <a href="#seccion"> rompen la ruta, por eso se hace scroll manual
const irA = (id) =>
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

function Home() {
  const [fotoAbierta, setFotoAbierta] = useState(null);

  // Cierra el visor con la tecla Escape
  useEffect(() => {
    if (fotoAbierta === null) return;
    const alPresionar = (e) => {
      if (e.key === "Escape") setFotoAbierta(null);
    };
    window.addEventListener("keydown", alPresionar);
    return () => window.removeEventListener("keydown", alPresionar);
  }, [fotoAbierta]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans">
      {/* --- NAVBAR --- */}
      <nav className="fixed top-0 w-full z-50 bg-zinc-950/80 backdrop-blur-md border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-6 h-20 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-600 rounded-full italic flex items-center justify-center font-black text-white">
              F
            </div>
            <span className="text-xl font-bold tracking-tighter uppercase">
              Estudio Jerez
            </span>
          </div>

          <div className="hidden md:flex gap-8 text-sm font-medium text-zinc-400">
            <button
              onClick={() => irA("servicios")}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Servicios
            </button>
            <button
              onClick={() => irA("galeria")}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Galería
            </button>
            {videos.length > 0 && (
              <button
                onClick={() => irA("videos")}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Videos
              </button>
            )}
            <button
              onClick={() => irA("contacto")}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Precios
            </button>
          </div>

          <Link
            to="/login"
            className="bg-white text-black px-5 py-2 rounded-full text-sm font-bold hover:bg-blue-500 hover:text-white transition-all"
          >
            Agendar cita
          </Link>
        </div>
      </nav>

      {/* --- HERO SECTION --- */}
      <header className="relative pt-32 pb-20 px-6">
        <div className="max-w-5xl mx-auto text-center">
          <span className="inline-block py-1 px-3 rounded-full bg-zinc-900 border border-zinc-800 text-xs font-bold text-blue-400 mb-6">
            FOTOGRAFÍA PROFESIONAL EN ZACATECAS
          </span>
          <h1 className="text-6xl md:text-8xl font-black mb-8 bg-gradient-to-b from-white to-zinc-500 bg-clip-text text-transparent leading-tight">
            Momentos que se <br /> vuelven eternos.
          </h1>
          <p className="text-zinc-400 text-xl max-w-2xl mx-auto mb-10 leading-relaxed">
            Capturamos la esencia de tus eventos más importantes con un enfoque
            cinematográfico y artístico.
          </p>
          <div className="flex flex-col md:flex-row justify-center gap-4">
            <button
              onClick={() => irA("galeria")}
              className="bg-blue-600 text-white px-10 py-4 rounded-full font-bold text-lg hover:bg-blue-500 transition-all shadow-lg shadow-blue-900/20 cursor-pointer"
            >
              Ver Portafolio
            </button>
            <button
              onClick={() => irA("servicios")}
              className="border border-zinc-700 px-10 py-4 rounded-full font-bold text-lg hover:bg-zinc-900 transition-all cursor-pointer"
            >
              Conocer más
            </button>
          </div>
        </div>
      </header>

      {/* --- SECCIÓN SERVICIOS --- */}
      <section id="servicios" className="py-24 px-6 bg-zinc-900/30">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {["Bodas", "Sesiones XV", "Retratos"].map((servicio) => (
              <div
                key={servicio}
                className="p-8 rounded-3xl bg-zinc-900 border border-zinc-800 hover:border-blue-500/50 transition-all group"
              >
                <div className="w-12 h-12 bg-zinc-800 rounded-2xl mb-6 group-hover:bg-blue-600 transition-colors"></div>
                <h3 className="text-2xl font-bold mb-4">{servicio}</h3>
                <p className="text-zinc-500">
                  Sesiones personalizadas con entrega digital en alta resolución
                  y retoque profesional.
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* --- SECCIÓN GALERÍA --- */}
      <section id="galeria" className="py-24 px-6">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-4xl font-bold mb-12">Galería Reciente</h2>

          {imagenes.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {imagenes.map((src, i) => (
                <button
                  key={src}
                  onClick={() => setFotoAbierta(i)}
                  className="aspect-[3/4] bg-zinc-900 rounded-2xl border border-zinc-800 overflow-hidden relative group cursor-pointer"
                  aria-label={`Ampliar foto ${i + 1}`}
                >
                  <img
                    src={src}
                    alt={`Foto ${i + 1} del portafolio de Estudio Jerez`}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-blue-600/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <span className="text-sm font-bold uppercase tracking-widest">
                      Ver Foto
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-zinc-500 italic">
              Aún no hay fotos en la galería.
            </p>
          )}
        </div>
      </section>

      {/* --- SECCIÓN VIDEOS --- */}
      {videos.length > 0 && (
        <section id="videos" className="py-24 px-6 bg-zinc-900/30">
          <div className="max-w-7xl mx-auto">
            <h2 className="text-4xl font-bold mb-12">Videos</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {videos.map((src, i) => (
                <div
                  key={src}
                  className="bg-zinc-900 rounded-3xl border border-zinc-800 overflow-hidden"
                >
                  <video
                    src={src}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full aspect-video bg-black object-cover"
                    aria-label={`Video ${i + 1} de Estudio Jerez`}
                  />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* --- SECCIÓN PRECIOS / CONTACTO --- */}
      <section id="contacto" className="py-24 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-4xl font-bold mb-4">Paquetes y precios</h2>
          <p className="text-zinc-400 mb-8">
            Inicia sesión para ver nuestros paquetes disponibles y agendar tu
            sesión en el horario que prefieras.
          </p>
          <Link
            to="/login"
            className="inline-block bg-blue-600 text-white px-10 py-4 rounded-full font-bold text-lg hover:bg-blue-500 transition-all shadow-lg shadow-blue-900/20"
          >
            Agendar cita
          </Link>
        </div>
      </section>

      {/* --- FOOTER --- */}
      <footer className="py-12 border-t border-zinc-900 text-center text-zinc-600 text-sm">
        <p>&copy; 2026 Estudio Jerez - Facultad de Ingeniería Sistemas</p>
      </footer>

      {/* --- VISOR DE FOTO AMPLIADA --- */}
      {fotoAbierta !== null && (
        <div
          className="fixed inset-0 z-[60] bg-zinc-950/90 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setFotoAbierta(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Foto ampliada"
        >
          <button
            onClick={() => setFotoAbierta(null)}
            className="absolute top-6 right-6 w-10 h-10 rounded-full bg-zinc-900 border border-zinc-700 text-zinc-300 hover:text-white font-bold cursor-pointer"
            aria-label="Cerrar"
          >
            ✕
          </button>
          <img
            src={imagenes[fotoAbierta]}
            alt={`Foto ${fotoAbierta + 1} ampliada`}
            className="max-h-full max-w-full rounded-2xl shadow-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

export default Home;
