/*
Integrated Admin Panel Prototype — Narihualá Turismo (fixed env safety)

This single-file React component is intended as a prototype admin + public site.
Fixes applied:
- Safely read environment variables (works when import.meta.env is undefined).
- Only initialize Firebase when config looks valid to avoid runtime errors.
- PublicUploader now calls the parent handler passed as prop instead of relying on DOM hacks.
- Minor robustness fixes and clearer comments.

IMPORTANT: In Vite use `VITE_...` vars. When testing locally without Vite, you can set NODE environment variables or leave them empty — the app will fallback to sample data.
*/

import React, { useEffect, useState } from "react";
import { initializeApp } from "firebase/app";
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
} from "firebase/firestore";
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage";

// -------------------- Safe env access --------------------
// Some runtimes (like Node-based previews) may not define import.meta.env.
// Use this helper to read Vite vars or process.env as a fallback.
const ENV = (typeof import !== "undefined" && typeof import.meta !== "undefined" && import.meta.env)
  ? import.meta.env
  : (typeof process !== "undefined" && process.env)
    ? process.env
    : {};

// Read variables safely
const ADMIN_SECRET = ENV.VITE_ADMIN_SECRET || ENV.VITE_ADMIN_SECRET?.toString?.() || "";
const OPENWEATHER_KEY = ENV.VITE_OPENWEATHER_API_KEY || ENV.VITE_OPENWEATHER_KEY || "";
const MAPS_KEY = ENV.VITE_GOOGLE_MAPS_API_KEY || "";

// -------------------- Firebase init (only if config present) --------------------
const firebaseApiKey = ENV.VITE_FIREBASE_API_KEY || ENV.FIREBASE_API_KEY || "";
let db = null;
let storage = null;
if (firebaseApiKey) {
  try {
    const firebaseConfig = {
      apiKey: firebaseApiKey,
      authDomain: ENV.VITE_FIREBASE_AUTH_DOMAIN || ENV.FIREBASE_AUTH_DOMAIN || "",
      projectId: ENV.VITE_FIREBASE_PROJECT_ID || ENV.FIREBASE_PROJECT_ID || "",
      storageBucket: ENV.VITE_FIREBASE_STORAGE_BUCKET || ENV.FIREBASE_STORAGE_BUCKET || "",
      messagingSenderId: ENV.VITE_FIREBASE_MESSAGING_SENDER_ID || ENV.FIREBASE_MESSAGING_SENDER_ID || "",
      appId: ENV.VITE_FIREBASE_APP_ID || ENV.FIREBASE_APP_ID || "",
    };
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    storage = getStorage(app);
    console.info("Firebase inicializado correctamente");
  } catch (e) {
    console.warn("Error inicializando Firebase:", e);
    db = null;
    storage = null;
  }
} else {
  console.info("Firebase no configurado: se usarán datos de ejemplo en el prototipo.");
}

// -------------------- Helpers --------------------
const todayString = () => new Date().toLocaleDateString("es-PE", { weekday: "short", year: "numeric", month: "short", day: "numeric" });

// -------------------- Component --------------------
export default function App() {
  // public content / state
  const [siteText, setSiteText] = useState({ title: "Descubre Narihualá", description: "Explora este sitio turístico" });
  const [businesses, setBusinesses] = useState([]);
  const [officialPhotos, setOfficialPhotos] = useState([]);
  const [publicPhotos, setPublicPhotos] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [weather, setWeather] = useState(null);

  // admin state
  const [adminSecretInput, setAdminSecretInput] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);

  // form states for admin operations
  const [newBiz, setNewBiz] = useState({ name: "", category: "", contact: "", imageFile: null });
  const [officialFile, setOfficialFile] = useState(null);
  const [officialCaption, setOfficialCaption] = useState("");

  useEffect(() => {
    // load initial data from Firestore if available, otherwise fallback to sample
    if (db) {
      loadBusinesses();
      loadOfficialPhotos();
      loadPublicPhotos();
      loadReviews();
    } else {
      // sample data fallback
      setBusinesses([
        { id: "b1", name: "Cafetería El Tallán", category: "Comida", contact: "+51 987654321" },
      ]);
      setOfficialPhotos([ { id: 'sample1', src: "https://placehold.co/600x400?text=Oficial+1", caption: "Foto oficial" } ]);
      setPublicPhotos([]);
      setReviews([
        { id: 'r1', author: 'Ana', text: 'Un lugar increíble, lleno de historia.', rating: 5, createdAt: new Date().toISOString() }
      ]);
    }
    // weather
    if (OPENWEATHER_KEY) fetchWeather();
  }, []);

  // -------------------- Firebase loaders --------------------
  async function loadBusinesses() {
    if (!db) return;
    try {
      const q = query(collection(db, "businesses"), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      setBusinesses(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (e) {
      console.error("loadBusinesses:", e);
    }
  }

  async function loadOfficialPhotos() {
    if (!db) return;
    try {
      const q = query(collection(db, "official_photos"), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      setOfficialPhotos(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (e) {
      console.error("loadOfficialPhotos:", e);
    }
  }

  async function loadPublicPhotos() {
    if (!db) return;
    try {
      const q = query(collection(db, "public_photos"), where("approved", "==", true), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      setPublicPhotos(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (e) {
      console.error("loadPublicPhotos:", e);
    }
  }

  async function loadReviews() {
    if (!db) return;
    try {
      const q = query(collection(db, "reviews"), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      setReviews(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (e) {
      console.error("loadReviews:", e);
    }
  }

  // -------------------- Weather --------------------
  async function fetchWeather() {
    try {
      const res = await fetch(`https://api.openweathermap.org/data/2.5/weather?q=Narihuala,PE&appid=${OPENWEATHER_KEY}&units=metric&lang=es`);
      if (!res.ok) throw new Error(`OpenWeather error ${res.status}`);
      const data = await res.json();
      setWeather(data);
    } catch (e) {
      console.error("fetchWeather:", e);
    }
  }

  // -------------------- Admin actions --------------------
  function handleAdminLogin(e) {
    e && e.preventDefault && e.preventDefault();
    if (!ADMIN_SECRET) return alert("VITE_ADMIN_SECRET no está configurada en las variables de entorno.");
    if (adminSecretInput === ADMIN_SECRET) {
      setIsAdmin(true);
    } else {
      alert("Clave incorrecta");
    }
  }

  async function handleAddBusiness(e) {
    e && e.preventDefault && e.preventDefault();
    if (!newBiz.name) return alert("Nombre requerido");
    try {
      let imgUrl = "";
      if (newBiz.imageFile && storage) {
        const fileRef = ref(storage, `businesses/${newBiz.imageFile.name}-${Date.now()}`);
        await uploadBytes(fileRef, newBiz.imageFile);
        imgUrl = await getDownloadURL(fileRef);
      }
      if (db) {
        await addDoc(collection(db, "businesses"), {
          name: newBiz.name,
          category: newBiz.category,
          contact: newBiz.contact,
          image: imgUrl,
          createdAt: new Date(),
        });
        setNewBiz({ name: "", category: "", contact: "", imageFile: null });
        await loadBusinesses();
      } else {
        setBusinesses([{ id: Date.now().toString(), name: newBiz.name, category: newBiz.category, contact: newBiz.contact, image: imgUrl }, ...businesses]);
        setNewBiz({ name: "", category: "", contact: "", imageFile: null });
      }
    } catch (e) {
      console.error("handleAddBusiness:", e);
      alert("Error al crear negocio");
    }
  }

  async function handleDeleteBusiness(id) {
    if (!confirm("Eliminar este negocio?")) return;
    try {
      if (db) await deleteDoc(doc(db, "businesses", id));
      setBusinesses(businesses.filter((b) => b.id !== id));
    } catch (e) {
      console.error("handleDeleteBusiness:", e);
    }
  }

  async function handleUploadOfficial(e) {
    e && e.preventDefault && e.preventDefault();
    if (!officialFile) return alert("Selecciona un archivo");
    try {
      if (!storage) throw new Error("Firebase Storage no configurado");
      const fref = ref(storage, `official_photos/${officialFile.name}-${Date.now()}`);
      await uploadBytes(fref, officialFile);
      const url = await getDownloadURL(fref);
      if (db) {
        await addDoc(collection(db, "official_photos"), { src: url, caption: officialCaption, createdAt: new Date() });
        setOfficialFile(null);
        setOfficialCaption("");
        await loadOfficialPhotos();
      }
    } catch (e) {
      console.error("handleUploadOfficial:", e);
      alert("Error al subir foto oficial");
    }
  }

  async function handleApprovePublic(photoId) {
    try {
      if (db) {
        const pdoc = doc(db, "public_photos", photoId);
        await updateDoc(pdoc, { approved: true });
        await loadPublicPhotos();
      }
    } catch (e) {
      console.error("handleApprovePublic:", e);
    }
  }

  // -------------------- Public upload for visitors --------------------
  async function handlePublicUpload(file, caption) {
    if (!file) return alert("Selecciona un archivo");
    try {
      if (!storage) throw new Error("Firebase Storage no configurado");
      const fref = ref(storage, `public_photos/${file.name}-${Date.now()}`);
      await uploadBytes(fref, file);
      const url = await getDownloadURL(fref);
      if (db) {
        await addDoc(collection(db, "public_photos"), { src: url, caption, approved: false, createdAt: new Date() });
        alert("Foto enviada para revisión");
        await loadPublicPhotos();
      }
    } catch (e) {
      console.error("handlePublicUpload:", e);
      alert("Error subiendo foto pública");
    }
  }

  // -------------------- Reviews (public) --------------------
  async function handleAddReview(e) {
    e && e.preventDefault && e.preventDefault();
    const name = e.target.elements.rname.value;
    const text = e.target.elements.rtext.value;
    const rating = Number(e.target.elements.rrating.value) || 5;
    if (!name || !text) return alert("Nombre y comentario requeridos");
    try {
      if (db) {
        await addDoc(collection(db, "reviews"), { author: name, text, rating, createdAt: new Date() });
        await loadReviews();
        e.target.reset();
      } else {
        setReviews([{ id: Date.now().toString(), author: name, text, rating }, ...reviews]);
        e.target.reset();
      }
    } catch (e) {
      console.error("handleAddReview:", e);
    }
  }

  // -------------------- UI --------------------
  return (
    <div className="font-sans bg-gray-50 text-gray-800 min-h-screen">
      {/* Top small weather bar */}
      <div className="bg-green-100 text-right py-2 px-4 text-sm text-green-800">
        <span className="mr-4">{todayString()}</span>
        <span>{weather ? `${weather.weather?.[0]?.description} · ${Math.round(weather.main?.temp)}°C` : "Cargando clima..."}</span>
      </div>

      {/* Header with socials on right */}
      <header className="bg-green-700 text-white p-4 shadow-md">
        <div className="max-w-6xl mx-auto flex justify-between items-center">
          <h1 className="text-2xl font-bold">Narihualá Turismo</h1>
          <div className="flex items-center gap-6">
            <nav className="space-x-4 hidden md:block">
              <a href="#intro" className="hover:text-yellow-200">Inicio</a>
              <a href="#negocios" className="hover:text-yellow-200">Negocios</a>
              <a href="#galeria" className="hover:text-yellow-200">Galería</a>
              <a href="#mapa" className="hover:text-yellow-200">Mapa</a>
              <a href="#resenas" className="hover:text-yellow-200">Reseñas</a>
            </nav>
            <div className="space-x-3">
              <a href="https://www.facebook.com" target="_blank" rel="noreferrer" className="text-sm">Facebook</a>
              <a href="https://www.tiktok.com" target="_blank" rel="noreferrer" className="text-sm">TikTok</a>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-6 space-y-10">
        {/* Intro */}
        <section id="intro" className="text-center">
          <h2 className="text-4xl font-bold text-green-700">{siteText.title}</h2>
          <p className="mt-2 text-lg">{siteText.description}</p>
        </section>

        {/* Businesses - public list */}
        <section id="negocios" className="bg-white p-6 rounded-lg shadow-md">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-2xl font-semibold text-green-700">Negocios aledaños</h3>
            {isAdmin && <span className="text-sm text-gray-500">Modo edición</span>}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {businesses.map((b) => (
              <article key={b.id} className="border rounded-lg p-4 flex gap-4 items-center">
                <div style={{ width: 110, height: 80, overflow: "hidden" }}>
                  <img src={b.image || "https://placehold.co/200x140?text=Foto"} alt={b.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold text-green-800">{b.name}</h4>
                  <div className="text-sm text-gray-600">{b.category}</div>
                  <div className="text-xs text-gray-500 mt-1">Contact: {b.contact}</div>
                </div>
                <div className="text-right">
                  {isAdmin ? (
                    <button className="text-red-600 text-sm" onClick={() => handleDeleteBusiness(b.id)}>Eliminar</button>
                  ) : (
                    <button className="bg-amber-500 text-white px-3 py-1 rounded text-sm">Contactar</button>
                  )}
                </div>
              </article>
            ))}
          </div>

          {/* Admin: add business form */}
          {isAdmin && (
            <form onSubmit={handleAddBusiness} className="mt-6 bg-gray-50 p-4 rounded">
              <h4 className="font-semibold mb-2">Agregar nuevo negocio</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <input value={newBiz.name} onChange={(e) => setNewBiz({ ...newBiz, name: e.target.value })} placeholder="Nombre" className="p-2 border rounded" />
                <input value={newBiz.category} onChange={(e) => setNewBiz({ ...newBiz, category: e.target.value })} placeholder="Categoría" className="p-2 border rounded" />
                <input value={newBiz.contact} onChange={(e) => setNewBiz({ ...newBiz, contact: e.target.value })} placeholder="Contacto" className="p-2 border rounded" />
              </div>
              <div className="mt-2">
                <input type="file" accept="image/*" onChange={(e) => setNewBiz({ ...newBiz, imageFile: e.target.files[0] })} />
              </div>
              <button type="submit" className="mt-2 bg-green-700 text-white px-4 py-2 rounded">Guardar negocio</button>
            </form>
          )}
        </section>

        {/* Galería oficial (admin) and public gallery */}
        <section id="galeria" className="bg-white p-6 rounded-lg shadow-md">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-2xl font-semibold text-green-700">Galería oficial</h3>
            <span className="text-sm text-gray-500">Fotos oficiales (solo admin)</span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
            {officialPhotos.map((p) => (
              <div key={p.id} className="rounded overflow-hidden shadow-sm">
                <img src={p.src} alt={p.caption} className="w-full h-36 object-cover" />
                {p.caption && <div className="p-2 text-sm">{p.caption}</div>}
              </div>
            ))}
          </div>

          {isAdmin && (
            <form onSubmit={handleUploadOfficial} className="space-y-2">
              <input type="file" accept="image/*" onChange={(e) => setOfficialFile(e.target.files[0])} />
              <input value={officialCaption} onChange={(e) => setOfficialCaption(e.target.value)} placeholder="Pie de foto (opcional)" className="p-2 border rounded w-full" />
              <button className="bg-green-700 text-white px-4 py-2 rounded">Subir foto oficial</button>
            </form>
          )}

          <hr className="my-4" />

          <h4 className="text-lg font-semibold mb-2">Galería del público</h4>
          <PublicUploader onUpload={handlePublicUpload} />

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
            {publicPhotos.map((p) => (
              <div key={p.id} className="rounded overflow-hidden shadow-sm">
                <img src={p.src} alt={p.caption} className="w-full h-36 object-cover" />
                {p.caption && <div className="p-2 text-sm">{p.caption}</div>}
                {isAdmin && !p.approved && (
                  <div className="p-2 text-right"><button onClick={() => handleApprovePublic(p.id)} className="bg-blue-600 text-white px-3 py-1 rounded">Aprobar</button></div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Map reduced on right style already used above in this layout */}
        <section id="mapa" className="bg-white p-6 rounded-lg shadow-md">
          <h3 className="text-2xl font-semibold text-green-700 mb-4">Ubicación</h3>
          <div className="md:flex md:gap-6">
            <div className="md:flex-1">
              <iframe title="map" src={`https://www.google.com/maps/embed/v1/place?key=${MAPS_KEY}&q=Narihualá+Perú`} width="100%" height="250" style={{ border: 0 }} loading="lazy"></iframe>
            </div>
            <div className="md:w-1/3 mt-4 md:mt-0">
              <h4 className="font-semibold text-green-700">Museo de Narihualá</h4>
              <p className="text-sm text-gray-600">Dirección, horarios y contacto (opcional)</p>
            </div>
          </div>
        </section>

        {/* Reviews */}
        <section id="resenas" className="bg-white p-6 rounded-lg shadow-md">
          <h3 className="text-2xl font-semibold text-green-700 mb-4">Reseñas</h3>
          <form onSubmit={handleAddReview} className="space-y-2 mb-4">
            <input name="rname" placeholder="Tu nombre" className="w-full p-2 border rounded" />
            <textarea name="rtext" placeholder="Tu reseña" className="w-full p-2 border rounded"></textarea>
            <select name="rrating" className="p-2 border rounded">
              {[5, 4, 3, 2, 1].map((n) => (<option key={n} value={n}>{n} estrellas</option>))}
            </select>
            <button className="bg-green-700 text-white px-4 py-2 rounded">Enviar reseña</button>
          </form>

          <div className="space-y-3">
            {reviews.map((r) => (
              <div key={r.id} className="border-t pt-2">
                <div className="flex justify-between items-center"><strong>{r.author}</strong><span className="text-sm text-gray-500">{new Date(r.createdAt?.seconds ? r.createdAt.seconds * 1000 : r.createdAt).toLocaleString()}</span></div>
                <div className="text-sm">{r.text}</div>
                <div className="text-yellow-500">{'★'.repeat(r.rating || 0)}</div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-green-700 text-white text-center p-6 mt-10">
        <p>© {new Date().getFullYear()} Narihualá Turismo. Todos los derechos reservados.</p>
        <div className="mt-3 space-x-4">
          <a href="https://www.facebook.com" target="_blank" rel="noreferrer">Facebook</a>
          <a href="https://www.tiktok.com" target="_blank" rel="noreferrer">TikTok</a>
        </div>
      </footer>

      {/* Admin login drawer */}
      {!isAdmin && (
        <div style={{ position: "fixed", right: 14, bottom: 14 }}>
          <button onClick={() => { const pw = prompt("Ingresa la clave de administrador:"); if(pw) { setAdminSecretInput(pw); if (pw === ADMIN_SECRET) setIsAdmin(true); else alert('Clave incorrecta'); } }} className="bg-gray-800 text-white px-3 py-2 rounded">Admin</button>
        </div>
      )}
    </div>
  );
}

// -------------------- Public uploader component --------------------
function PublicUploader({ onUpload }) {
  const [file, setFile] = useState(null);
  const [caption, setCaption] = useState("");

  return (
    <div className="mb-2">
      <p className="text-sm text-gray-600">Si deseas, comparte una foto de tu visita (aparecerá después de aprobación).</p>
      <div className="mt-2">
        <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0])} />
        <input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Descripción (opcional)" className="p-2 border rounded ml-2" />
        <button onClick={() => { if (!file) return alert('Selecciona archivo'); onUpload(file, caption); setFile(null); setCaption(''); }} className="ml-2 bg-blue-600 text-white px-3 py-1 rounded">Subir foto</button>
      </div>
    </div>
  );
}
echo "# Narihuala-pagina-web" >> README.md
git init
git add README.md
git commit -m "Primera confirmación"
git branch -M main
git remote add origin git@github.com:nicolcc030325-arte/Narihuala-pagina-web.git
git push -u origin main