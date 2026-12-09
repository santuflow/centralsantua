require('dotenv').config(); 
const express = require('express');
const cors = require('cors');
const path = require('path');
const axios = require('axios');
const session = require('express-session');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const MI_IP_PRIVADA = "190.99.71.6";

// --- CONFIGURACIÓN DE BASE DE DATOS REAL (MONGODB) ---
const mongoose = require('mongoose');

mongoose.connect(process.env.MONGO_URI)
    .then(() => {
        console.log("------------------------------------------");
        console.log("✅ CONEXIÓN EXITOSA: Central Santua está en la nube.");
        console.log("------------------------------------------");
    })
    .catch(err => {
        console.log("------------------------------------------");
        console.log("❌ ERROR DE CONEXIÓN A MONGODB:");
        console.log(err.message);
        console.log("------------------------------------------");
    });

// 1. Visitas html
    const statsSchema = new mongoose.Schema({
    nombre: { type: String, default: "global" },
    visitasTotales: { type: Number, default: 0 }
});
const Stats = mongoose.model('Stats', statsSchema);

// 1. Molde de los Stickers
const stickerSchema = new mongoose.Schema({
    id_qr: { type: String, unique: true },
    activado: { type: Boolean, default: false },
    pago_confirmado: { type: Boolean, default: false },
    emailDuenio: String,
    alias: String,
    telefono: String,
    mensaje: String,
    tipo: String,
    lote_id: String,
    fecha_creacion: { type: Date, default: Date.now }
});
const Sticker = mongoose.models.Sticker || mongoose.model('Sticker', stickerSchema);

// 2. Molde para Hallazgos (Encontré algo)
const hallazgoSchema = new mongoose.Schema({
    nro: String,
    categoria: String,
    fecha: String,
    telefono: { type: String, required: true, default: "S/D" },
    detalles: Object,
    idInterno: { type: Number, unique: true }
});
const Hallazgo = mongoose.models.Hallazgo || mongoose.model('Hallazgo', hallazgoSchema);

// 3. Molde para Búsquedas (Perdí algo)
const busquedaSchema = new mongoose.Schema({
    nro: String,
    categoria: String,
    fecha: String,
    telefono: { type: String, required: true, default: "S/D" },
    detalles: Object
});
const Busqueda = mongoose.models.Busqueda || mongoose.model('Busqueda', busquedaSchema);

// =========================================
// FUNCIÓN DE APOYO (Indispensable para nroLimpio)
// =========================================
function normalizar(texto) {
    if (!texto) return "";
    return texto.toString().trim().replace(/[\s\.\-]/g, "").toUpperCase();
}

// Molde para Usuarios (Email y Contraseña)
const usuarioSchema = new mongoose.Schema({
    username: String,
    email: { type: String, unique: true, required: true },
    password: String, 
    google_id: String,
    foto: String, // <--- Agregué la coma necesaria aquí
    referidoPor: { type: String, default: null }, 
    invitacionesExitosas: { type: Number, default: 0 },
    fechaRegistro: { type: Date, default: Date.now }
});
const Usuario = mongoose.model('Usuario', usuarioSchema);
Usuario.createIndexes();

const app = express();
// Indicarle a Express que confíe en el proxy de Render para leer las IPs reales
app.set('trust proxy', true);

app.use(express.json()); 
app.use(express.urlencoded({ extended: true }));

// --- BASES DE DATOS EN MEMORIA ---
let hallazgos = []; 
let busquedas = []; 
let baseDeDatosSimulada = [];

// --- ESTADÍSTICAS REALES (Sustituye a tus variables anteriores) ---
let visitasTotales = 0;
let usuariosActivos = new Map(); 
const historialAntiSpam = new Map(); // NUEVO: Para límite de 2 registros/10min

// --- EL CONTADOR AHORA ES EN LA NUBE ---
app.use(async (req, res, next) => {
    // 1. Obtenemos la IP de quien entra
    const ipCliente = req.headers['x-forwarded-for'] || req.socket.remoteAddress;

    // 2. Si la IP es la tuya, pasamos de largo sin sumar nada
    if (ipCliente.includes(MI_IP_PRIVADA)) {
        return next(); 
    }

    // 3. Si es un usuario común y entra a la Home, sumamos
    if (req.path === '/' || req.path === '/index.html' || req.path === '') {
        try {
            const stats = await Stats.findOneAndUpdate(
                { nombre: "global" },
                { $inc: { visitasTotales: 1 } },
                { new: true, upsert: true }
            );
            visitasTotales = stats.visitasTotales;
            console.log(`📈 Nueva visita (pública): ${visitasTotales}`);
        } catch (err) {
            console.error("Error al actualizar visitas:", err.message);
        }
    }
    next();
});

// Ruta para que el HTML consulte el número
app.get('/api/visitas-publicas', (req, res) => {
    res.json({ total: visitasTotales });
});


// 🔐 SISTEMA ANTI FUERZA BRUTA + BLOQUEO PERMANENTE

const intentos = {};
const bloqueados = {};

app.get('/admin.html', (req, res) => {

    // 📡 obtener IP real (importante en Render)
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket.remoteAddress;

    // 🚫 bloquear IP permanente
    if (bloqueados[ip]) {
        console.log("🚫 Intento de IP bloqueada:", ip);
        return res.status(403).send('IP bloqueada permanentemente');
    }

    const auth = req.headers.authorization;

    // 🔐 pedir login
    if (!auth) {
        res.setHeader('WWW-Authenticate', 'Basic realm="Admin"');
        return res.status(401).send('Login requerido');
    }

    const base64 = auth.split(' ')[1];
    const decoded = Buffer.from(base64, 'base64').toString();
    const [user, pass] = decoded.split(':');

    // ❌ credenciales incorrectas
    if (user !== 'santua4224' || pass !== 'benja42783833') {

        intentos[ip] = (intentos[ip] || 0) + 1;

        console.log(`❌ Intento fallido ${intentos[ip]} desde IP: ${ip}`);

        // 🔥 BLOQUEO PERMANENTE después de 5 intentos
        if (intentos[ip] >= 3) {
            bloqueados[ip] = true;
            console.log("🚫 IP bloqueada permanentemente:", ip);
            return res.status(403).send('Demasiados intentos. IP bloqueada permanentemente');
        }

        res.setHeader('WWW-Authenticate', 'Basic realm="Admin"');
        return res.status(401).send('Credenciales incorrectas');
    }

    // ✅ login correcto → reset intentos
    intentos[ip] = 0;

    console.log("✅ Login correcto desde IP:", ip);

    return res.sendFile(__dirname + '/public/admin.html');
});

// 🔐 ACCESO INDEPENDIENTE A ADMIN2.HTML (Panel de Vendedores)
app.get('/admin2.html', (req, res) => {

    // 📡 Obtener IP real (Render)
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket.remoteAddress;

    // 🚫 Bloquear si la IP está sancionada
    if (bloqueados[ip]) {
        console.log("🚫 Intento de IP bloqueada en Admin2:", ip);
        return res.status(403).send('IP bloqueada permanentemente');
    }

    const auth = req.headers.authorization;

    // 🔐 Pedir login
    if (!auth) {
        res.setHeader('WWW-Authenticate', 'Basic realm="Admin2"');
        return res.status(401).send('Login requerido');
    }

    const base64 = auth.split(' ')[1];
    const decoded = Buffer.from(base64, 'base64').toString();
    const [user, pass] = decoded.split(':');

    // ❌ Credenciales incorrectas
    if (user !== 'santua4224' || pass !== 'benja42783833') {

        intentos[ip] = (intentos[ip] || 0) + 1;

        console.log(`❌ Intento fallido ${intentos[ip]} en Admin2 desde IP: ${ip}`);

        // 🔥 BLOQUEO PERMANENTE después de 3 intentos
        if (intentos[ip] >= 3) {
            bloqueados[ip] = true;
            console.log("🚫 IP bloqueada permanentemente:", ip);
            return res.status(403).send('Demasiados intentos. IP bloqueada permanentemente');
        }

        res.setHeader('WWW-Authenticate', 'Basic realm="Admin2"');
        return res.status(401).send('Credenciales incorrectas');
    }

    // ✅ Login correcto → reset intentos
    intentos[ip] = 0;

    console.log("✅ Login correcto en Admin2 desde IP:", ip);

    return res.sendFile(__dirname + '/public/admin2.html');
});

app.use(express.static('public'));


// 1. IMPORTANTE: Agregá esto justo antes de la sesión para que Render (el proxy) pase las cookies correctamente
app.set('trust proxy', 1); 

// 2. CONFIGURACIÓN DE SESIÓN PROFESIONAL
app.use(session({
    secret: process.env.SESSION_SECRET || 'santua_secreto_777', 
    resave: true, // Cambialo a true para forzar el guardado
    saveUninitialized: false,
    name: 'santua_session',
    cookie: { 
        maxAge: 1000 * 60 * 60 * 24 * 365,
        httpOnly: true,
        secure: false, // Ponelo en false hasta que tengas SSL/HTTPS funcionando perfecto
        sameSite: 'lax' // Más estable para navegadores móviles
    }
}));


app.use(passport.initialize());
app.use(passport.session());

// Configuración de Passport para Google
// Configuración de Passport para Google
passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.CALLBACK_URL,
    proxy: true 
}, async (accessToken, refreshToken, profile, done) => {
    try {
        // 1. Extraemos el email y lo limpiamos
        const email = (profile.emails && profile.emails.length > 0) 
            ? profile.emails[0].value.toLowerCase().trim() 
            : null;

        if (!email) {
            console.error("❌ Google no devolvió un email.");
            return done(new Error("No se obtuvo email de Google"));
        }

        // 2. BUSCAMOS EN LA BASE DE DATOS REAL (MongoDB)
        let usuario = await Usuario.findOne({ email: email });
        
        if (!usuario) {
            // 3. Si no existe, lo creamos de verdad en la nube
            usuario = new Usuario({
                username: profile.displayName || "Usuario Nuevo",
                email: email,
                foto: (profile.photos && profile.photos[0]) ? profile.photos[0].value : null,
                google_id: profile.id 
            });
            await usuario.save();
            console.log(`✅ NUEVO USUARIO GMAIL: ${email} guardado en MongoDB.`);
        } else {
            // 4. Si ya existía, nos aseguramos de que tenga el ID de Google vinculado
            if (!usuario.google_id) {
                usuario.google_id = profile.id;
                await usuario.save();
                console.log(`🔗 VINCULADO: Usuario previo (${email}) ahora usa Google.`);
            }
        }
        
        // Devolvemos el usuario de la base de datos
        return done(null, usuario);

    } catch (err) {
        console.error("❌ ERROR CRÍTICO EN LOGIN GOOGLE:", err.message);
        return done(err, null);
    }
}));

// No olvides tener configurado el serialize y deserialize para que la sesión se mantenga
passport.serializeUser((user, done) => {
    done(null, user);
});

passport.deserializeUser((obj, done) => {
    done(null, obj);
});


passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((obj, done) => done(null, obj));

// --- FUNCIÓN DE SEGURIDAD PARA ADMIN ---
function asegurarAdmin(req, res, next) {
    // 1. ¿Está logueado con Google?
    // 2. ¿Su mail es el tuyo?
    const miEmailAdmin = "rodrigosantua2@gmail.com"; 

    if (req.isAuthenticated() && req.user.email === miEmailAdmin) {
        return next(); // Sos vos, pasá tranquilo
    }
    
    // Si no sos vos, lo mandamos al login con un mensaje de error
    console.log(`⚠️ INTENTO DE INTRUSIÓN de: ${req.user ? req.user.email : 'Anónimo'}`);
    res.status(403).send("<h1>Acceso Denegado</h1><p>No tenés permisos para estar acá.</p><a href='/login.html'>Volver</a>");
}

// =========================================
// 1. RUTA PARA REPORTAR (ENCONTRÉ ALGO)
// =========================================
app.post('/api/reportar', async (req, res) => {
    // Desestructuramos los campos del body que vamos a usar directamente
    const { nro, categoria, telefono, whatsapp, tel, celular, detalles, contacto } = req.body;
    
    const nroLimpio = normalizar(nro);
    const catFija = categoria ? categoria.toUpperCase() : "OTRO";
    
    // Tu lógica para determinar el telefonoFinal
    const telefonoFinal = 
        (telefono && telefono.trim() !== '') ? telefono.trim() : 
        (contacto && contacto.trim() !== '') ? contacto.trim() :
        (whatsapp && whatsapp.trim() !== '') ? whatsapp.trim() : 
        (celular && celular.trim() !== '') ? celular.trim() : 
        (tel && tel.trim() !== '') ? tel.trim() : 
        "S/D";

    console.log("📩 TELEFONO RECIBIDO y FINAL:", telefonoFinal);

    const yaExisteBusquedaEnAdmin = hallazgos.some(
        h => h.nro === nroLimpio && h.categoria === catFija
    );

    const alguienLoBusca = busquedas.find(
        b => b.nro === nroLimpio && b.categoria === catFija
    );

    // ❌ SI YA EXISTE → cortar acá
    if (yaExisteBusquedaEnAdmin) {
        return res.json({ 
            success: false, 
            error: "repetido",
            message: `El número ${nroLimpio} ya está registrado como hallazgo en la categoría ${catFija}.` 
        });
    }

    // ✅ SI NO EXISTE → guardamos
    // Creamos el objeto para guardar en la memoria local (hallazgos[])
    const nuevoParaMemoria = { 
        ...req.body, // Mantenemos el spread para la memoria local si dependes de todo el body
        nro: nroLimpio, 
        categoria: catFija,
        telefono: telefonoFinal, // Usamos el telefonoFinal procesado
        fecha: new Date().toLocaleString(), // Generamos la fecha como string
        idInterno: Date.now() 
    };

    hallazgos.push(nuevoParaMemoria);

    // Creamos un objeto específico para MongoDB, asegurando que los campos sean correctos
    const nuevoParaMongoDB = {
        nro: nroLimpio,
        categoria: catFija,
        telefono: telefonoFinal, // ¡Este es el campo que nos importa para MongoDB!
        fecha: nuevoParaMemoria.fecha, // Usamos la fecha ya generada como string
        detalles: detalles || {}, // Aseguramos que 'detalles' se incluya
        idInterno: nuevoParaMemoria.idInterno // Reutilizamos el idInterno
    };

    try {
        await new Hallazgo(nuevoParaMongoDB).save(); 
        console.log(`✅ NUBE: Hallazgo guardado con Tel: ${telefonoFinal}`);
    } catch (error) {
        console.error("❌ Error guardando hallazgo en NUBE:", error.message);
        // Opcional: Si falla la base de datos, podrías querer quitarlo de la memoria local
        // hallazgos = hallazgos.filter(h => h.idInterno !== nuevoParaMemoria.idInterno);
        // Y devolver un error al cliente. Por ahora, solo logueamos.
    }

    // 🔍 SI HAY MATCH
    if (alguienLoBusca) {
        return res.json({ 
            success: true, 
            matchInmediato: true, 
            datosDuenio: alguienLoBusca 
        });
    }

    // ✅ TODO OK
    res.json({ 
        success: true, 
        matchInmediato: false, 
        datosDuenio: null 
    });
});
// =========================================
// 2. RUTA PARA BUSCAR (PERDÍ ALGO) 
// =========================================
app.post('/api/buscar', async (req, res) => { 
    try {
        // 1. Extraemos capturando ambas posibilidades para el contacto
        const { nro, categoria, telefono, whatsapp, tel, celular, detalles } = req.body; // <-- Incluimos 'detalles'
        const nroLimpio = normalizar(nro);
        const catFija = categoria ? categoria.toUpperCase() : "OTRO";

        // 2. Aseguramos el dato de contacto: prioridad a telefono, luego whatsapp, o S/D
        const telefonoFinal = 
            (telefono && telefono.trim() !== '') ? telefono.trim() : 
            (whatsapp && whatsapp.trim() !== '') ? whatsapp.trim() : 
            (celular && celular.trim() !== '') ? celular.trim() : 
            (tel && tel.trim() !== '') ? tel.trim() : 
            "S/D";

        console.log("📩 TELEFONO RECIBIDO y FINAL:", telefonoFinal);

        // BUSCAMOS SI YA EXISTE ESTA BÚSQUEDA EN EL ADMIN
        const yaExisteBusquedaEnAdmin = busquedas.some(b => b.nro === nroLimpio && b.categoria === catFija);

        // BUSCAMOS SI YA FUE ENCONTRADO (MATCH)
        const yaEncontrado = hallazgos.find(h => h.nro === nroLimpio && h.categoria === catFija);

        // --- LÓGICA DE REGISTRO EN ADMIN ---
        if (!yaExisteBusquedaEnAdmin) {
            // Objeto para guardar en la memoria local (busquedas[])
            const busquedaParaMemoria = { 
                ...req.body, // Mantenemos el spread para la memoria local
                nro: nroLimpio, 
                categoria: catFija,
                telefono: telefonoFinal, // Usamos el telefonoFinal procesado
                fecha: new Date().toLocaleString() 
            };
            
            // Guardamos en la memoria local (Panel Admin actual)
            busquedas.push(busquedaParaMemoria);

            // Objeto específico para MongoDB, asegurando que los campos sean correctos
            const busquedaParaMongoDB = {
                nro: nroLimpio,
                categoria: catFija,
                telefono: telefonoFinal, // ¡Este es el campo que nos importa para MongoDB!
                fecha: busquedaParaMemoria.fecha, // Usamos la fecha ya generada como string
                detalles: detalles || {} // Aseguramos que 'detalles' se incluya
            };

            // --- GUARDADO EN LA NUBE (MONGODB) ---
            try {
                const nuevaBusquedaNube = new Busqueda(busquedaParaMongoDB);
                await nuevaBusquedaNube.save(); 
                console.log(`🔍 NUBE: Búsqueda guardada - [${catFija}] ${nroLimpio} - Tel: ${telefonoFinal}`);
            } catch (error) {
                console.error("❌ Error al guardar búsqueda en MongoDB:", error.message);
                // Opcional: Si falla la base de datos, podrías querer quitarlo de la memoria local
                // busquedas = busquedas.filter(b => b.nro !== nroLimpio || b.categoria !== catFija);
            }
        }

        // --- LÓGICA DE RESPUESTA AL USUARIO ---

        // SI YA APARECIÓ (MATCH)
        if (yaEncontrado) {
            return res.json({ 
                success: true, 
                found: true, // Mantengo compatibilidad si usas 'found' o 'encontrado'
                encontrado: true, 
                datos: yaEncontrado 
            });
        }

        // SI NO APARECIÓ Y YA LO ESTABA BUSCANDO
        if (yaExisteBusquedaEnAdmin) {
            return res.json({ 
                success: false, 
                error: "repetido",
                message: `Ya tienes una búsqueda activa para el número ${nroLimpio}.` 
            });
        }

        // SI ES TODO NUEVO Y NO HAY MATCH
        res.json({ 
            success: true, 
            encontrado: false 
        });

    } catch (err) {
        console.error("Error crítico en /api/buscar:", err);
        if (!res.headersSent) {
            res.status(500).json({ success: false, message: "Error interno del servidor" });
        }
    }
});

// =========================================
// 3. RUTA ADMIN (DATOS Y STATS)
// =========================================
app.get('/api/admin/data', (req, res) => {
    // Enviamos TODO al admin para que pueda gestionar
    res.json({ 
        hallazgos, 
        busquedas, 
        stickers: baseDeDatosSimulada // <--- Agregamos esto
    });
});

// Ruta para las métricas de arriba del panel
app.get('/api/admin/stats', (req, res) => {
    const ahora = Date.now();
    // Limpieza de online real (1 min inactividad)
    for (let [ip, ultimoAcceso] of usuariosActivos) {
        if (ahora - ultimoAcceso > 60000) usuariosActivos.delete(ip);
    }

    res.json({ 
        online: usuariosActivos.size || 1, 
        visitas: visitasTotales 
    });
});

// =========================================
// 4. RUTAS DE BORRADO (CORREGIDAS PARA MATCH)
// =========================================

// Borrar ambos cuando es un MATCH (Memoria + Nube)
app.delete('/api/admin/borrar/match/:nro', async (req, res) => { // <--- Agregamos async
    const nroABorrar = req.params.nro;
    
    // 1. Mantenemos tus contadores para la respuesta
    const hallazgosAntes = hallazgos.length;
    const busquedasAntes = busquedas.length;

    // 2. BORRADO EN LA NUBE (Nuevo)
    try {
        await Hallazgo.deleteMany({ nro: nroABorrar });
        await Busqueda.deleteMany({ nro: nroABorrar });
    } catch (err) {
        console.log("Error borrando en nube:", err.message);
    }

    // 3. BORRADO EN MEMORIA (Tu código original intacto)
    hallazgos = hallazgos.filter(h => h.nro !== nroABorrar);
    busquedas = busquedas.filter(b => b.nro !== nroABorrar);

    console.log(`🧹 LIMPIEZA TOTAL DE MATCH (NUBE Y MEMORIA): ${nroABorrar}`);
    
    // 4. Tu respuesta original sin cambios
    res.json({ 
        success: true, 
        eliminadosH: hallazgosAntes - hallazgos.length,
        eliminadosB: busquedasAntes - busquedas.length 
    });
});

// Borrar solo Hallazgo (Nube + Memoria)
app.delete('/api/admin/borrar/hallazgo/:nro', async (req, res) => { // <--- Agregamos async
    const nroABorrar = req.params.nro;

    // 1. Intentamos borrar en la Nube
    try {
        await Hallazgo.deleteOne({ nro: nroABorrar });
    } catch (err) {
        console.log("Error borrando hallazgo en nube:", err.message);
    }

    // 2. Tu lógica original de Memoria (Intacta)
    const index = hallazgos.findIndex(h => h.nro === nroABorrar);
    if (index !== -1) {
        hallazgos.splice(index, 1);
        console.log(`🧹 Hallazgo eliminado de Nube y Memoria: ${nroABorrar}`);
        return res.json({ success: true });
    }
    res.status(404).json({ success: false });
});

// Borrar solo Búsqueda (Nube + Memoria)
app.delete('/api/admin/borrar/busqueda/:nro', async (req, res) => { // <--- Agregamos async
    const nroABorrar = req.params.nro;

    // 1. Intentamos borrar en la Nube
    try {
        await Busqueda.deleteOne({ nro: nroABorrar });
    } catch (err) {
        console.log("Error borrando búsqueda en nube:", err.message);
    }

    // 2. Tu lógica original de Memoria (Intacta)
    const index = busquedas.findIndex(b => b.nro === nroABorrar);
    if (index !== -1) {
        busquedas.splice(index, 1);
        console.log(`🧹 Búsqueda eliminada de Nube y Memoria: ${nroABorrar}`);
        return res.json({ success: true });
    }
    res.status(404).json({ success: false });
});

// RUTA PARA LOS CONTADORES DE LA HOME
app.get('/api/contadores', async (req, res) => {
    try {
        const totalHallazgos = await Hallazgo.countDocuments();
        const totalBusquedas = await Busqueda.countDocuments();
        
        res.json({
            totalHallazgos,
            totalBusquedas
        });
    } catch (error) {
        console.error("Error al obtener contadores:", error);
        res.json({ totalHallazgos: 0, totalBusquedas: 0 });
    }
});
// --- RUTA DE REGISTRO PROFESIONAL Y SEGURA ---
app.post('/api/registro', async (req, res) => {
    try {
        // 1. Extraemos y limpiamos los datos de entrada
        const { username, password } = req.body;
        
        // Verificamos que el email exista antes de transformarlo para evitar errores
        if (!req.body.email || !username || !password) {
            return res.status(400).json({ 
                success: false, 
                message: "Todos los campos son obligatorios" 
            });
        }

        const email = req.body.email.toLowerCase().trim();

        // 2. Buscamos en la base de datos real (MongoDB)
        // Esto bloquea tanto a los que ya existen como a los que entraron por Google
        const usuarioExistente = await Usuario.findOne({ email: email });
        
        if (usuarioExistente) {
            console.log(`⚠️ Intento de duplicado para el correo: ${email}`);
            return res.status(400).json({ 
                success: false, 
                message: "Este correo ya está registrado en Central Santua" 
            });
        }

        // 3. Creamos el nuevo usuario con el modelo de Mongoose
        const nuevoUsuario = new Usuario({ 
            username: username.trim(), 
            email: email, 
            password: password // En el futuro podrías usar bcrypt aquí para más pro
        });

        // 4. Guardamos en la nube (Persistencia total)
        await nuevoUsuario.save();

        // --- AGREGAR ESTO AQUÍ (Lógica de Referidos) ---
        if (req.body.referido) {
            await Usuario.findOneAndUpdate(
                { email: req.body.referido }, 
                { $inc: { invitacionesExitosas: 1 } }
            );
            console.log(`Punto otorgado a: ${req.body.referido}`);
        }
        // ----------------------------------------------
    
        console.log("------------------------------------------");
        console.log(`✅ REGISTRO EXITOSO: ${username} (${email})`);
        console.log("------------------------------------------");

        // 5. Respuesta profesional al frontend
        return res.status(201).json({ 
            success: true, 
            message: "Usuario creado con éxito. Ya podés iniciar sesión." 
        });

    } catch (error) {
        // Manejo de errores detallado para el log, pero genérico para el usuario (seguridad)
        console.error("❌ ERROR CRÍTICO EN REGISTRO:", error.message);
        return res.status(500).json({ 
            success: false, 
            message: "Error técnico en el servidor. Reintentá en unos minutos." 
        });
    }
});

app.post('/api/login', async (req, res, next) => {
    try {
        // 1. VALIDACIÓN DE ENTRADA: Evita que el server trabaje con datos nulos
        if (!req.body.email || !req.body.password) {
            return res.status(400).json({ message: "Email y contraseña son requeridos" });
        }

        const email = req.body.email.toLowerCase().trim();
        const { password } = req.body;

        // 2. BUSQUEDA EN NUBE: Usamos el modelo Usuario de MongoDB
        const usuarioEncontrado = await Usuario.findOne({ email: email, password: password });

        if (usuarioEncontrado) {
            // 3. LOGUEAR EN PASSPORT: Mantenemos tu flujo original
            req.login(usuarioEncontrado, (err) => {
                if (err) return next(err);

                // 4. PERSISTENCIA DE SESIÓN: Para que sus QR aparezcan en su perfil
                req.session.user = { email: usuarioEncontrado.email }; 

                console.log(`✅ Login exitoso: ${email}`);
                return res.status(200).json({ 
                    message: "Bienvenido",
                    username: usuarioEncontrado.username,
                    logueado: true 
                });
            });
        } else {
            // Error de credenciales (No cambiamos el mensaje para no confundir al usuario)
            return res.status(401).json({ message: "Correo o contraseña incorrectos" });
        }
    } catch (error) {
        // Manejo de errores profesional
        console.error("❌ Error crítico en login:", error.message);
        return res.status(500).json({ message: "Error interno del servidor" });
    }
});

// =========================================
// CONFIGURACIÓN MERCADO PAGO
// =========================================
const { MercadoPagoConfig, Preference } = require('mercadopago');

const client = new MercadoPagoConfig({ 
    accessToken: 'APP_USR-7751639628824719-021612-dbddd90a31825e1b6fa2cb41fa93b3e4-2118365527' 
});
 
// 2. RUTA PARA GENERAR LOTE (Actualizada con MongoDB y manteniendo compatibilidad)
app.post('/api/generar-lote-seguro', async (req, res) => {
    try {
        const { cantidad, tipo, lote_id } = req.body; 
        const nuevosIDs = [];
        const crypto = require('crypto');
        const ahora = new Date();

        const nombreFinalLote = lote_id || `LOTE-${ahora.getDate()}/${ahora.getMonth() + 1} ${ahora.getHours()}:${ahora.getMinutes()}:${ahora.getSeconds()}`;

        // CONFIGURACIÓN DE VELOCIDAD: Procesamos de a 500 en 500
        const CHUNK_SIZE = 500;

        for (let i = 0; i < cantidad; i += CHUNK_SIZE) {
            const stickersParaChunk = [];
            const limite = Math.min(i + CHUNK_SIZE, cantidad);

            for (let j = i; j < limite; j++) {
                const randomHex = crypto.randomBytes(4).toString('hex').toUpperCase();
                const idPro = `CS-${randomHex.slice(0, 4)}-${randomHex.slice(4, 8)}`;
                
                nuevosIDs.push(idPro);

                const datosSticker = {
                    id_qr: idPro,
                    tipo: tipo,
                    activado: false,
                    lote_id: nombreFinalLote,
                    fecha_creacion: ahora,
                    seguridad: "Nivel Criptográfico"
                };

                stickersParaChunk.push(datosSticker);
                
                // Mantenemos la base simulada por si la usás en otro lado
                if (typeof baseDeDatosSimulada !== 'undefined') {
                    baseDeDatosSimulada.push(datosSticker);
                }
            }

            // GUARDADO MASIVO: Inserta 500 de un solo viaje a la nube
            await Sticker.insertMany(stickersParaChunk);
            console.log(`[${nombreFinalLote}] -> Guardados ${limite} de ${cantidad}...`);
        }
        
        console.log(`✅ Lote ${nombreFinalLote} completado con éxito.`);
        res.json({ ids: nuevosIDs, lote: nombreFinalLote });

    } catch (e) {
        console.error("Error al generar lote grande:", e);
        res.status(500).json({ error: "Error al procesar el lote", detalle: e.message });
    }
});

// 3. RUTA DE ESTADÍSTICASs1
app.get('/api/stats', (req, res) => {
    const generados = baseDeDatosSimulada.length;
    const activados = baseDeDatosSimulada.filter(qr => qr.activado === true).length;
    
    //console.log(`Enviando stats: Generados ${generados}`);
    res.json({ generados, activados });
});


// REEMPLAZA TU RUTA /crear-preferencia POR ESTA:
app.post("/crear-preferencia", async (req, res) => {
    try {
        const { id_qr } = req.body; 
        const preference = new Preference(client);
        
        const result = await preference.create({
            body: {
                items: [{
                    title: `Activación Central Santua ID: ${id_qr}`,
                    quantity: 1,
                    unit_price: 7000.00, 
                    currency_id: "ARS"
                }],
                payment_methods: {
                    excluded_payment_types: [], // No bloqueamos nada: permite crédito y débito.
                    installments: 12,           // Permite hasta 12 cuotas.
                    default_payment_method_id: null // No fuerza ninguno, deja que el usuario elija.
                },
                external_reference: id_qr, 
                notification_url: `https://centralsantua.com.ar/api/webhook-pagos`, 
                back_urls: {
                    // AGREGAMOS EL ID A LAS URLS DE RETORNO
                    success: `https://centralsantua.com.ar/perfil.html?activacion=exitosa&id=${id_qr}`,
                    failure: `https://centralsantua.com.ar/presentacion_pago.html?error=pago_fallido&id=${id_qr}`,
                    pending: `https://centralsantua.com.ar/perfil.html?id=${id_qr}`
                },
                auto_return: "approved",
            }
        });
        res.json({ id: result.id });
    } catch (error) {
        console.error("Error MP:", error);
        res.status(500).json({ error: error.message });
    }
});

// BUSCA ESTO AL FINAL DE TU SERVER.JS Y REEMPLÁZALO:
app.get("/api/validar-qr/:id", (req, res) => {
    const id = req.params.id.toUpperCase().trim();
    const sticker = baseDeDatosSimulada.find(s => s.id_qr === id);

    if (sticker && sticker.activado) {
        // SI YA ESTÁ ACTIVO: Mandamos a recuperar.html
        return res.json({ 
            status: "activado", 
            redirect: `recuperar.html?id=${id}` 
        });
    } else {
        // SI ES NUEVO: Mandamos a pagar
        return res.json({ 
            status: "nuevo", 
            redirect: `presentacion_pago.html?id=${id}` 
        });
    }
});

// Ruta para crear preferencias de donación/apoyo al proyecto
app.post('/api/crear-preferencia-donacion', async (req, res) => {
    try {
        const { monto } = req.body;

        // Validación básica
        if (!monto || isNaN(monto)) {
            return res.status(400).json({ message: "Monto no válido" });
        }

        // Usamos el "client" y la "Preference" que ya configuraste en la línea 455
        const preference = new Preference(client);
        
        const result = await preference.create({
            body: {
                items: [{
                    title: "Apoyo al Proyecto - Central Santua",
                    quantity: 1,
                    unit_price: Number(monto),
                    currency_id: "ARS"
                }],
                back_urls: {
                    success: "https://centralsantua.com.ar/index.html?pago=exitoso", 
                    failure: "https://centralsantua.com.ar/index.html?pago=error",
                    pending: "https://centralsantua.com.ar/index.html?pago=pendiente"
                },
                auto_return: "approved",
            }
        });

        // Mercado Pago devuelve el link en result.init_point
        if (result.init_point) {
            console.log(`✅ Donación generada: $${monto}`);
            res.json({ init_point: result.init_point });
        } else {
            throw new Error("No se obtuvo init_point");
        }

    } catch (error) {
        console.error("❌ Error en Donación MP:", error);
        res.status(500).json({ 
            message: "Error interno al conectar con Mercado Pago",
            detalle: error.message 
        });
    }
});


// REEMPLAZA TU RUTA /api/sticker/configurar POR ESTA:
app.post('/api/sticker/configurar', async (req, res) => { // <--- Agregamos async
    const { id, alias, telefono, mensaje, tipo } = req.body;
    const nroID = id.toUpperCase().trim();

    try {
        // 1. ACTUALIZAMOS EN LA NUBE (MongoDB)
        const stickerDB = await Sticker.findOneAndUpdate(
            { id_qr: nroID },
            { alias, telefono, mensaje, tipo },
            { new: true }
        );

        if (stickerDB && stickerDB.activado) {
            // 2. ACTUALIZAMOS EN MEMORIA (Para que el Panel Admin lo vea al toque)
            const stickerMemoria = baseDeDatosSimulada.find(s => s.id_qr === nroID);
            if (stickerMemoria) {
                stickerMemoria.alias = alias;
                stickerMemoria.telefono = telefono;
                stickerMemoria.mensaje = mensaje;
                stickerMemoria.tipo = tipo;
            }
            
            console.log(`✅ NUBE: Datos guardados para sticker ${nroID}`);
            res.json({ success: true });
        } else {
            console.log(`❌ Intento de configuración sin pago o inexistente: ${nroID}`);
            res.status(403).json({ success: false, message: "El sticker no ha sido pagado todavía." });
        }
    } catch (error) {
        console.error("Error al configurar sticker:", error);
        res.status(500).json({ success: false });
    }
});

app.get('/api/sticker/consultar/:id', (req, res) => {
    const id = req.params.id.toUpperCase().trim();
    const sticker = baseDeDatosSimulada.find(s => s.id_qr === id);

    if (sticker && sticker.activado) {
        res.json({
            telefono: sticker.telefono,
            mensaje: sticker.mensaje,
            tipo: sticker.tipo
        });
    } else {
        res.status(404).json({ error: "No activado o no existe" });
    }
});

// nada
// --- NUEVO: WEBHOOK DE ACTIVACIÓN BLINDADA ---
app.post('/api/webhook-pagos', async (req, res) => {
    const { query } = req;
    
    // Si Mercado Pago nos avisa de un pago
    if (query.type === "payment") {
        const paymentId = query['data.id'];
        
        try {
            // 1. Verificamos el pago directamente con Mercado Pago usando tu Token
            const response = await axios.get(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
                headers: { 'Authorization': `Bearer APP_USR-7751639628824719-021612-dbddd90a31825e1b6fa2cb41fa93b3e4-2118365527` }
            });

            const data = response.data;

            // 2. Si el pago está aprobado de verdad...
            if (data.status === "approved") {
                const idQR = data.external_reference; // El ID que guardamos al crear la preferencia
                
                // 3. Buscamos y activamos directamente en MongoDB (Base real)
            const stickerDB = await Sticker.findOneAndUpdate(
                { id_qr: idQR }, 
                { activado: true, pago_confirmado: true },
                { new: true }
            );

            if (stickerDB) {
                console.log(`⭐⭐⭐ SEGURIDAD: Sticker ${idQR} ACTIVADO EN MONGODB POR PAGO REAL`);
                // Actualizamos también la memoria para el panel admin actual
                const indexMemoria = baseDeDatosSimulada.findIndex(s => s.id_qr === idQR);
                if (indexMemoria !== -1) {
                    baseDeDatosSimulada[indexMemoria].activado = true;
                    baseDeDatosSimulada[indexMemoria].pago_confirmado = true;
                }
            }
            }
        } catch (error) {
            console.error("Error validando pago:", error.message);
        }
    }
    // Siempre respondemos 200 a MP
    res.sendStatus(200);
});

// RUTA DE REFUERZO: Activa el sticker en MongoDB y Memoria
app.get('/api/verificar-y-activar/:id', async (req, res) => { // <--- Importante el async
    const id = req.params.id.toUpperCase().trim();
    const emailUsuario = (req.user && req.user.email) || (req.session.user && req.session.user.email) || "Sin Correo";

    try {
        // 1. Grabamos en la Nube (MongoDB)
        const stickerDB = await Sticker.findOneAndUpdate(
            { id_qr: id },
            { activado: true, pago_confirmado: true, emailDuenio: emailUsuario },
            { new: true, upsert: true } // Lo crea si no existe
        );

        // 2. Sincronizamos la memoria para el Panel Admin
        const index = baseDeDatosSimulada.findIndex(s => s.id_qr === id);
        if (index !== -1) {
            baseDeDatosSimulada[index].activado = true;
            baseDeDatosSimulada[index].pago_confirmado = true;
            baseDeDatosSimulada[index].emailDuenio = emailUsuario;
        } else {
            baseDeDatosSimulada.push(stickerDB);
        }

        console.log(`📡 NUBE: Sticker ${id} blindado para ${emailUsuario}`);
        res.json({ success: true, status: "activado" });
    } catch (error) {
        console.error("Error en refuerzo:", error);
        res.status(500).json({ success: false });
    }
});

// RUTA PROTEGIDA: Solo deja leer el archivo si sos el admin
app.get('/admin.html', asegurarAdmin, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// --- RUTAS DE AUTENTICACIÓN GOOGLE ---

// 1. Dispara la ventana de Google
app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

// 2. Recibe al usuario de vuelta de Google
app.get('/auth/google/callback', 
    passport.authenticate('google', { failureRedirect: '/login.html' }),
    (req, res) => {
        // MODIFICADO: Agregamos la señal para que index.html active el menú al toque
        res.redirect('/index.html?login=success'); 
    }
);

// 3. Ruta para que el frontend sepa quién está conectado
app.get('/api/usuario_actual', (req, res) => {
    if (req.isAuthenticated()) {
        res.json({ logueado: true, user: req.user });
    } else {
        res.json({ logueado: false });
    }
});

// 4. Cerrar sesión (Corregido para limpieza total)
app.get('/api/logout', (req, res) => {
    req.session.destroy((err) => { // Destruye la sesión en el servidor
        req.logout(() => {
            res.clearCookie('connect.sid'); // Borra la cookie del navegador
            res.status(200).json({ status: "OK" }); 
        });
    });
});

// FUNCIÓN PARA BAJAR TODO DE LA NUBE AL EMPEZAR EL SERVIDOR
async function cargarDatosDeNube() {
    try {
        // Bajamos los 4 tipos de datos al mismo tiempo (agregamos Stats)
        const [stickersEnNube, hallazgosEnNube, busquedasEnNube, statsEnNube] = await Promise.all([
            Sticker.find({}),
            Hallazgo.find({}),
            Busqueda.find({}),
            Stats.findOne({ nombre: "global" }) // <--- Nueva línea para las visitas
        ]);

        // Llenamos las listas de memoria con lo que habia en la nube
        baseDeDatosSimulada = stickersEnNube;
        hallazgos = hallazgosEnNube;
        busquedas = busquedasEnNube;

        // Si existen estadísticas en la nube, actualizamos la variable local
        if (statsEnNube) {
            visitasTotales = statsEnNube.visitasTotales;
        }
         
        console.log("------------------------------------------");
        console.log(`☁️  SANTUA CLOUD SYNC COMPLETA:`);
        console.log(`   ✅ Stickers: ${baseDeDatosSimulada.length}`);
        console.log(`   ✅ Hallazgos: ${hallazgos.length}`);
        console.log(`   ✅ Búsquedas: ${busquedas.length}`);
        console.log(`   ✅ Visitas: ${visitasTotales}`); // Mostramos el contador recuperado
        console.log("------------------------------------------");
    } catch (err) {
        console.log("❌ Error en sincronización inicial:", err.message);
    }
}

// Ejecutamos la carga apenas arranca el server
cargarDatosDeNube();

// ESTA ES LA RUTA QUE LE FALTA A TU SERVIDOR
app.get('/api/mis-stickers', async (req, res) => {
    try {
        // 1. Verificamos si hay un usuario logueado por Google
        const emailUsuario = req.user ? req.user.email.toLowerCase() : null;

        if (!emailUsuario) {
            return res.json({ success: false, message: "No logueado", stickers: [] });
        }

        // 2. Buscamos en MongoDB SOLO los stickers que le pertenecen a este email
        const misStickers = await Sticker.find({ emailDuenio: emailUsuario });

        console.log(`Buscando stickers para: ${emailUsuario} - Encontrados: ${misStickers.length}`);

        res.json({ 
            success: true, 
            stickers: misStickers 
        });
    } catch (error) {
        console.error("Error al obtener stickers:", error);
        res.status(500).json({ success: false, stickers: [] });
    }
});

// Ruta para que el Admin guarde un nuevo Punto de Venta
app.post('/api/admin/guardar-pdv', async (req, res) => {
    try {
        // 'PDV' es el modelo que moviste arriba en el paso 3
        const nuevoPDV = new PDV(req.body); 
        await nuevoPDV.save(); 
        
        console.log("✅ Guardado en la nube:", req.body.nombre);
        res.status(200).json({ message: "OK" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error en el servidor" });
    }
});

// Ruta para que los usuarios vean los locales en el mapa
app.get('/api/puntos-venta', async (req, res) => {
    try {
        const locales = await PDV.find(); // Trae todos los locales de la base de datos
        res.json(locales);
    } catch (error) {
        res.status(500).json({ error: "Error al obtener locales" });
    }
});

// Ruta para obtener los 10 usuarios que más gente trajeron
app.get('/api/ranking-invitados', async (req, res) => {
    try {
        const topReferidos = await Usuario.find({ invitacionesExitosas: { $gt: 0 } })
            .sort({ invitacionesExitosas: -1 }) // Ordenar de mayor a menor
            .limit(25) // Solo los 10 mejores
            .select('username foto invitacionesExitosas'); // Solo enviamos datos públicos

        res.json({
            success: true,
            ranking: topReferidos
        });
    } catch (error) {
        console.error("Error al obtener ranking:", error);
        res.status(500).json({ success: false, message: "Error al cargar el ranking" });
    }
});

app.get('/api/stats-privadas', (req, res) => {
    // Render y otros proxies suelen mandar la IP real en 'x-forwarded-f5or'
    const ipCliente = req.headers['x-forwarded-for'] || req.socket.remoteAddress;

    if (ipCliente.includes(MI_IP_PRIVADA)) {
        res.json({ visitas: visitasTotales });
    } else {
        res.status(403).json({ error: "No autorizado" });
    }
});


// Molde para Vendedores / Distribuidores
const vendedorSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    nombreCompleto: String,
    whatsapp: String,
    lotesAsignados: [String], // IDs de los lotes asignados (ej: ["LOTE-18/10 17:30:00"])
    saldoCobrado: { type: Number, default: 0 }, // Dinero histórico ya pagado
    fechaCreacion: { type: Date, default: Date.now }
});
const Vendedor = mongoose.models.Vendedor || mongoose.model('Vendedor', vendedorSchema);


// =========================================
// GESTIÓN DE VENDEDORES Y LOTES
// =========================================

// 1. Crear un nuevo vendedor (Desde el Admin)
app.post('/api/admin/crear-vendedor', async (req, res) => {
    try {
        const { username, password, nombreCompleto, whatsapp } = req.body;
        const nuevoVendedor = new Vendedor({ username, password, nombreCompleto, whatsapp });
        await nuevoVendedor.save();
        res.json({ success: true, message: "Vendedor creado con éxito" });
    } catch (error) {
        res.status(500).json({ success: false, error: "El usuario ya existe o hubo un error." });
    }
});

// 2. Listar todos los vendedores y su balance actual (Calculado en base a activaciones)
app.get('/api/admin/vendedores', async (req, res) => {
    try {
        const vendedores = await Vendedor.find({});
        const resultado = [];

        for (let v of vendedores) {
            // Buscamos cuántos stickers de sus lotes asignados ya están activados
            const stickersDelVendedor = await Sticker.find({ lote_id: { $in: v.lotesAsignados } });
            const activados = stickersDelVendedor.filter(s => s.activado).length;
            const totalGenerado = activados * 2500;
            const saldoPendiente = totalGenerado - v.saldoCobrado;

            resultado.push({
                username: v.username,
                nombreCompleto: v.nombreCompleto,
                whatsapp: v.whatsapp,
                lotes: v.lotesAsignados,
                totalActivados: activados,
                saldoPendiente: saldoPendiente > 0 ? saldoPendiente : 0,
                saldoCobrado: v.saldoCobrado
            });
        }
        res.json({ success: true, vendedores: resultado });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 3. Asignar un Lote a un Vendedor
app.post('/api/admin/asignar-lote', async (req, res) => {
    try {
        const { username, lote_id } = req.body;
        await Vendedor.findOneAndUpdate({ username }, { $addToSet: { lotesAsignados: lote_id } });
        res.json({ success: true, message: "Lote asignado correctamente" });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 4. Marcar saldo como Pagado (Blanquear/Descontar saldo a 0 o restar lo cobrado)
app.post('/api/admin/pagar-vendedor', async (req, res) => {
    try {
        const { username, montoAPagar } = req.body;
        await Vendedor.findOneAndUpdate({ username }, { $inc: { saldoCobrado: montoAPagar } });
        res.json({ success: true, message: "Pago registrado con éxito" });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 5. Panel del Vendedor: Ver sus lotes y saldo
app.post('/api/vendedor/dashboard', async (req, res) => {
    try {
        const { username, password } = req.body;
        const vendedor = await Vendedor.findOne({ username, password });
        
        if (!vendedor) {
            return res.status(401).json({ success: false, message: "Credenciales incorrectas" });
        }

        // Buscar todos los stickers de sus lotes
        const stickers = await Sticker.find({ lote_id: { $in: vendedor.lotesAsignados } });
        const activados = stickers.filter(s => s.activado).length;
        const totalGenerado = activados * 2500;
        const saldoDisponible = totalGenerado - vendedor.saldoCobrado;

        res.json({
            success: true,
            nombreCompleto: vendedor.nombreCompleto,
            lotes: vendedor.lotesAsignados,
            stickers: stickers,
            stats: {
                totalStickers: stickers.length,
                activados: activados,
                saldoDisponible: saldoDisponible > 0 ? saldoDisponible : 0
            }
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});


// =========================================
// MÓDULO DE CÓDIGOS DE ACTIVACIÓN (VOUCHERS)
// =========================================
const codigoSchema = new mongoose.Schema({
    codigo: { type: String, unique: true, index: true },
    usado: { type: Boolean, default: false },
    usado_en_qr: { type: String, default: null },
    fecha_creacion: { type: Date, default: Date.now },
    fecha_uso: { type: Date, default: null }
});
const CodigoActivacion = mongoose.models.CodigoActivacion || mongoose.model('CodigoActivacion', codigoSchema);

// 1. Ruta para generar lote de códigos al azar
app.post('/api/admin/generar-codigos', async (req, res) => {
    try {
        const { cantidad } = req.body;
        const cant = parseInt(cantidad);
        if (!cant || cant <= 0) return res.status(400).json({ success: false, error: "Cantidad inválida" });

        const crypto = require('crypto');
        const nuevosCodigos = [];
        const documentosParaGuardar = [];
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Caracteres limpios sin confusiones (sin O, 0, I, 1)

        while (nuevosCodigos.length < cant) {
            let codigo = '';
            const randomBytes = crypto.randomBytes(5);
            for (let i = 0; i < 5; i++) {
                codigo += chars[randomBytes[i] % chars.length];
            }

            if (!nuevosCodigos.includes(codigo)) {
                nuevosCodigos.push(codigo);
                documentosParaGuardar.push({ codigo, usado: false });
            }
        }

        try {
            await CodigoActivacion.insertMany(documentosParaGuardar, { ordered: false });
        } catch (e) {
            // Manejo silencioso si ocurre alguna colisión de índice único
        }

        console.log(`🎫 Generados y guardados ${cant} códigos de activación.`);
        res.json({ success: true, codigos: nuevosCodigos });
    } catch (error) {
        console.error("Error generando códigos:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// 2. Ruta para canjear un código y activar cualquier sticker
app.post('/api/activar-con-codigo', async (req, res) => {
    try {
        const { id_qr, codigo } = req.body;
        if (!id_qr || !codigo) {
            return res.status(400).json({ success: false, message: "Faltan datos obligatorios." });
        }

        const codigoLimpio = codigo.toUpperCase().trim();
        const qrLimpio = id_qr.toUpperCase().trim();

        // Verificar código
        const codigoDoc = await CodigoActivacion.findOne({ codigo: codigoLimpio });
        if (!codigoDoc) {
            return res.status(400).json({ success: false, message: "El código ingresado no existe." });
        }
        if (codigoDoc.usado) {
            return res.status(400).json({ success: false, message: "Este código ya fue utilizado anteriormente." });
        }

        // Verificar sticker
        const stickerDB = await Sticker.findOne({ id_qr: qrLimpio });
        if (!stickerDB) {
            return res.status(404).json({ success: false, message: "El ID de QR no existe en la base de datos." });
        }
        if (stickerDB.activado) {
            return res.status(400).json({ success: false, message: "Este sticker ya se encuentra activado." });
        }

        // Quemar/Marcar código como usado
        codigoDoc.usado = true;
        codigoDoc.usado_en_qr = qrLimpio;
        codigoDoc.fecha_uso = new Date();
        await codigoDoc.save();

        // Activar sticker
        const emailUsuario = (req.user && req.user.email) || (req.session.user && req.session.user.email) || "Sin Correo";
        stickerDB.activado = true;
        stickerDB.pago_confirmado = true;
        stickerDB.emailDuenio = emailUsuario;
        await stickerDB.save();

        // Sincronizar memoria local
        if (typeof baseDeDatosSimulada !== 'undefined') {
            const index = baseDeDatosSimulada.findIndex(s => s.id_qr === qrLimpio);
            if (index !== -1) {
                baseDeDatosSimulada[index].activado = true;
                baseDeDatosSimulada[index].pago_confirmado = true;
                baseDeDatosSimulada[index].emailDuenio = emailUsuario;
            }
        }

        console.log(`✅ VOUCHER CANJEADO: Código [${codigoLimpio}] activó el QR [${qrLimpio}]`);
        res.json({ success: true, message: "¡Sticker activado con éxito!" });

    } catch (error) {
        console.error("Error al activar con código:", error);
        res.status(500).json({ success: false, message: "Error interno del servidor." });
    }
});



// --- MOLDE Y RUTAS DE PUBLICIDAD (NUBE) ---
const publicidadSchema = new mongoose.Schema({
    titulo: String,
    texto: String,
    link: String,
    textoBoton: String,
    imagen: { type: String, default: "" }
});
const Publicidad = mongoose.models.Publicidad || mongoose.model('Publicidad', publicidadSchema);

// Obtener anuncios para la web pública
app.get('/api/publicidades', async (req, res) => {
    try {
        let pubs = await Publicidad.find();
        if (pubs.length === 0) {
            const def = await Publicidad.create({
                titulo: "HACÉ CRECER TU NEGOCIO",
                texto: "Promocioná tu marca o servicio en Central Santua y llegá a nuevas personas.",
                link: "https://wa.me/5491151436396?text=Hola%2C%20quiero%20adquirir%20un%20espacio%20publicitario%20en%20Central%20Santua.",
                textoBoton: "ADQUIRÍ TU ESPACIO PUBLICITARIO"
            });
            pubs = [def];
        }
        res.json(pubs);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Guardar/Actualizar anuncios desde el Admin
app.post('/api/admin/publicidades/guardar', async (req, res) => {
    try {
        const { anuncios } = req.body;
        await Publicidad.deleteMany({});
        if (anuncios && anuncios.length > 0) {
            await Publicidad.insertMany(anuncios);
        }
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// --- MOLDE Y LÓGICA DE JUEGO Y CLICS (NUBE) ---
const clickSchema = new mongoose.Schema({
    email: { type: String, unique: true, required: true },
    username: { type: String, default: "Usuario" },
    foto: { type: String, default: "" },
    redSocial: { type: String, default: "" },
    totalClicks: { type: Number, default: 0 }
});
const ClickUser = mongoose.models.ClickUser || mongoose.model('ClickUser', clickSchema);

const globalStatsSchema = new mongoose.Schema({
    nombre: { type: String, default: "global_clicks" },
    contadorGlobal: { type: Number, default: 0 }
});
const GlobalStat = mongoose.models.GlobalStat || mongoose.model('GlobalStat', globalStatsSchema);

const ganadorSchema = new mongoose.Schema({
    email: String,
    username: String,
    clickNumero: Number,
    codigoPremio: String,
    fecha: { type: Date, default: Date.now }
});
const Ganador = mongoose.models.Ganador || mongoose.model('Ganador', ganadorSchema);



// =========================================
// SISTEMA DE USUARIOS ONLINE REALES (NUBE MONGODB)
// =========================================
const onlineSchema = new mongoose.Schema({
    ip: { type: String, unique: true },
    ultimoAcceso: { type: Date, default: Date.now }
});
const OnlineUser = mongoose.models.OnlineUser || mongoose.model('OnlineUser', onlineSchema);

// Middleware corregido y robusto para registrar la IP real
app.use(async (req, res, next) => {
    try {
        // Obtenemos la IP real evaluando varias cabeceras de proxy y la conexión directa
        let ip = req.headers['x-forwarded-for'] || req.ip || req.socket.remoteAddress;
        if (ip) {
            // Si x-forwarded-for trae varias IPs separadas por comas, tomamos la primera (la del cliente real)
            if (ip.includes(',')) {
                ip = ip.split(',')[0].trim();
            }
            // Limpiamos prefijos de IPv6 si vinieran incluidos
            ip = ip.replace(/^::ffff:/, '');

            await OnlineUser.findOneAndUpdate(
                { ip: ip },
                { ultimoAcceso: new Date() },
                { upsert: true, setDefaultsOnInsert: true }
            );
        }
    } catch (e) {
        console.error("Error registrando usuario online:", e);
    }
    next();
});

// Actualizar conteo en /api/juego/datos
// (Dentro de tu ruta app.get('/api/juego/datos', ...)):
// onlineCount: sesionesOnline.size

// Molde de Chat Global
const chatSchema = new mongoose.Schema({
    username: String,
    texto: String,
    fecha: { type: Date, default: Date.now }
});
const ChatMsg = mongoose.models.ChatMsg || mongoose.model('ChatMsg', chatSchema);

app.get('/api/chat/mensajes', async (req, res) => {
    try {
        const mensajes = await ChatMsg.find({}).sort({ fecha: -1 }).limit(30);
        res.json({ success: true, mensajes: mensajes.reverse() });
    } catch(e) { res.json({ success: false, mensajes: [] }); }
});

app.post('/api/chat/enviar', async (req, res) => {
    try {
        if (!req.isAuthenticated() && (!req.session || !req.session.user)) {
            return res.status(401).json({ success: false, message: "Inicia sesión para chatear." });
        }
        const email = req.user ? req.user.email : req.session.user.email;
        const ClickUser = mongoose.model('ClickUser');
        const userDoc = await ClickUser.findOne({ email });
        const username = userDoc ? userDoc.username : email.split('@')[0];

        const { texto } = req.body;
        if(!texto || texto.trim() === "") return res.json({ success: false });

        await ChatMsg.create({ username, texto: texto.substring(0, 200) });
        res.json({ success: true });
    } catch(e) { res.status(500).json({ success: false }); }
});


// =========================================
// RUTAS DE ADMIN: REINICIOS INDEPENDIENTES
// =========================================

// 1. Reiniciar SOLO el contador global
app.post('/api/admin/reiniciar-global', async (req, res) => {
    try {
        await GlobalStat.findOneAndUpdate(
            { nombre: "global_clicks" },
            { contadorGlobal: 0 },
            { upsert: true }
        );
        console.log("🔄 ADMIN: Contador global reiniciado a 0.");
        res.json({ success: true, message: "Contador global puesto en 0 con éxito." });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 2. Reiniciar el ranking de clics de los usuarios Y vaciar el historial de clics
app.post('/api/admin/reiniciar-usuarios', async (req, res) => {
    try {
        await ClickUser.updateMany({}, { totalClicks: 0 });
        await HistorialClick.deleteMany({}); // <-- Cambiá HistorialClick si tu modelo se llama distinto
        console.log("🔄 ADMIN: Clics de usuarios y historial reiniciados a 0.");
        res.json({ success: true, message: "Ranking de usuarios e historial puestos en 0 con éxito." });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 3. Reiniciar SOLO el historial de ganadores
app.post('/api/admin/reiniciar-ganadores', async (req, res) => {
    try {
        await Ganador.deleteMany({});
        console.log("🔄 ADMIN: Historial de ganadores borrado.");
        res.json({ success: true, message: "Historial de ganadores limpiado con éxito." });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});


// Tabla de premios ganadores y donaciones configurables por el Admin
const premioConfigSchema = new mongoose.Schema({
    numeroGanador: { type: Number, unique: true, required: true },
    codigoPremio: { type: String, required: true },
    donanteNombre: { type: String, default: "Central Santua" },
    donanteRed: { type: String, default: "" },
    montoPesos: { type: String, default: "" },
    reclamado: { type: Boolean, default: false },
    fechaCreacion: { type: Date, default: Date.now }
});
const PremioConfig = mongoose.models.PremioConfig || mongoose.model('PremioConfig', premioConfigSchema);

// Ruta para obtener los datos del juego incluyendo el Muro de Donantes
app.get('/api/juego/datos', async (req, res) => {
    try {
        const hace30Segundos = new Date(Date.now() - 30000);
        await OnlineUser.deleteMany({ ultimoAcceso: { $lt: hace30Segundos } });
        const onlineCount = await OnlineUser.countDocuments();

        const statGlobal = await GlobalStat.findOne({ nombre: "global_clicks" });
        const contadorGlobal = statGlobal ? statGlobal.contadorGlobal : 0;

        const ranking = await ClickUser.find({})
            .sort({ totalClicks: -1 })
            .limit(30)
            .select('username foto redSocial totalClicks email');

        const ganadoresRaw = await Ganador.find({}).sort({ fecha: -1 }).limit(10);
        
        const ultimosGanadores = [];
        for (let g of ganadoresRaw) {
            const perfilUser = await ClickUser.findOne({ email: g.email });
            ultimosGanadores.push({
                username: g.username,
                clickNumero: g.clickNumero,
                foto: perfilUser ? perfilUser.foto : (g.foto || ""),
                redSocial: perfilUser ? perfilUser.redSocial : "",
                fecha: g.fecha
            });
        }

        // Traemos todos los premios y donaciones ordenados por el número de clic
        const muroDonantes = await PremioConfig.find({}).sort({ numeroGanador: 1 });

// ⏰ CONSULTA DEL RELOJ (Faltaba agregar esto dentro de la ruta)
        const configReloj = await Configuracion.findOne({ clave: "reloj_juego" });
        let tiempoProximoJuego = configReloj ? configReloj.tiempoObjetivo : null;


        let miPerfil = null;
        if (req.isAuthenticated() || (req.session && req.session.user)) {
            const email = req.user ? req.user.email : req.session.user.email;
            miPerfil = await ClickUser.findOne({ email });
        }

        res.json({
            success: true,
            contadorGlobal,
            onlineCount: onlineCount > 0 ? onlineCount : 1,
            ranking,
            ultimosGanadores,
            muroDonantes,
            miPerfil,
            tiempoProximoJuego
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// Ruta de Admin para guardar o actualizar un premio/donación
app.post('/api/admin/configurar-premio', async (req, res) => {
    try {
        const { numeroGanador, codigoPremio, donanteNombre, donanteRed, montoPesos } = req.body;
        
        if (!numeroGanador || !codigoPremio) {
            return res.status(400).json({ success: false, message: "Número de clic y código son obligatorios." });
        }

        await PremioConfig.findOneAndUpdate(
            { numeroGanador: Number(numeroGanador) },
            {
                numeroGanador: Number(numeroGanador),
                codigoPremio: codigoPremio.trim().toUpperCase(),
                donanteNombre: donanteNombre ? donanteNombre.trim() : "Central Santua",
                donanteRed: donanteRed ? donanteRed.trim() : "",
                montoPesos: montoPesos ? montoPesos.trim() : "",
                reclamado: false
            },
            { upsert: true, new: true }
        );

        res.json({ success: true, message: `Premio configurado en el clic #${numeroGanador}` });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// Ruta de Admin para eliminar un premio del muro
app.delete('/api/admin/eliminar-premio/:id', async (req, res) => {
    try {
        await PremioConfig.findByIdAndDelete(req.params.id);
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// =========================================
// RUTAS DE JUEGO BLINDADAS Y ATÓMICAS (CERO PÉRDIDAS / CERO DOBLES GANADORES)
// =========================================

// 🛡️ Mapa en memoria temporal para registrar el último clic de cada usuario (Anti-bots / Anti-autoclics)
const controlAntiBots = new Map();

// Ruta para registrar clics con concurrencia masiva blindada
app.post('/api/juego/clic', async (req, res) => {
    try {
        if (!req.isAuthenticated() && (!req.session || !req.session.user)) {
            return res.status(401).json({ success: false, message: "Debes iniciar sesión para jugar." });
        }
        const email = req.user ? req.user.email : req.session.user.email;

        // 🛡️ FILTRO ANTI-BOT / ANTI-AUTOCLIC (Rechaza si mandan clics a más de 20 por segundo)
        const ahoraClick = Date.now();
        const ultimoRegistro = controlAntiBots.get(email) || 0;

        if (ahoraClick - ultimoRegistro < 50) {
            return res.status(429).json({ 
                success: false, 
                message: "¡Demasiado rápido! Estás enviando clics de forma automatizada." 
            });
        }
        controlAntiBots.set(email, ahoraClick);
        // ----------------------------------------------------------------------------------


        // 1. INCREMENTO GLOBAL ATÓMICO: Devuelve el número exacto sin importar cuántos clics entren a la vez
        let statGlobal = await GlobalStat.findOneAndUpdate(
            { nombre: "global_clicks" },
            { $inc: { contadorGlobal: 1 } },
            { new: true, upsert: true }
        );
        const numeroActual = statGlobal.contadorGlobal;

        // 2. INCREMENTO DE USUARIO ATÓMICO: Suma 1 de forma segura al perfil
        let userClick = await ClickUser.findOneAndUpdate(
            { email },
            { $inc: { totalClicks: 1 } },
            { new: true, upsert: true, setDefaultsOnInsert: true }
        );

        // Si es un usuario nuevo creado al instante, aseguramos su nombre/foto por defecto
        if (!userClick.username || userClick.username === "Usuario") {
            const nombreDef = (req.user && req.user.username) ? req.user.username : email.split('@')[0];
            const fotoDef = (req.user && req.user.foto) ? req.user.foto : "";
            userClick.username = nombreDef;
            if (!userClick.foto) userClick.foto = fotoDef;
            await userClick.save();
        }

        // 3. REVISIÓN Y BLOQUEO ATÓMICO DE PREMIO (Evita doble ganador absoluto)
        // Usamos findOneAndUpdate buscando que 'reclamado: false' para que, si dos clics 
        // caen en el mismo milisegundo, MongoDB solo le entregue el premio al primero y rechace al segundo.
        const premioConfigurado = await PremioConfig.findOneAndUpdate(
            { numeroGanador: numeroActual, reclamado: false },
            { $set: { reclamado: true } },
            { new: true }
        );

        let ganoPremio = null;

        if (premioConfigurado) {
            ganoPremio = premioConfigurado.codigoPremio;

            // Guardamos de forma segura el registro del ganador oficial
            await Ganador.create({
                email,
                username: userClick.username,
                clickNumero: numeroActual,
                codigoPremio: ganoPremio
            });
            
            console.log(`🎉 ¡PREMIO RECLAMADO! Clic N° ${numeroActual} para el usuario ${email} con código ${ganoPremio}`);
        }

        // Guardar en historial único e irrepetible
        await HistorialClic.findOneAndUpdate(
            { numeroClic: numeroActual },
            {
                $setOnInsert: {
                    numeroClic: numeroActual,
                    email,
                    username: userClick.username,
                    foto: userClick.foto || "",
                    redSocial: userClick.redSocial || "",
                    fecha: new Date()
                }
            },
            { upsert: true }
        );

        res.json({
            success: true,
            contadorGlobal: numeroActual,
            misClicks: userClick.totalClicks,
            gano: !!ganoPremio,
            codigoPremio: ganoPremio
        });

    } catch (e) {
        console.error("Error crítico en clic atómico de juego:", e);
        res.status(500).json({ success: false, error: e.message });
    }
});

// Ruta para actualizar el perfil del jugador de forma segura
app.post('/api/juego/actualizar-perfil', async (req, res) => {
    try {
        if (!req.isAuthenticated() && (!req.session || !req.session.user)) {
            return res.status(401).json({ success: false, message: "No autorizado" });
        }
        const email = req.user ? req.user.email : req.session.user.email;
        const { username, foto, redSocial } = req.body;

        const updateData = { username, redSocial };
        if (foto) updateData.foto = foto;

        await ClickUser.findOneAndUpdate(
            { email },
            updateData,
            { upsert: true }
        );

        res.json({ success: true, message: "Perfil actualizado con éxito" });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});


// =========================================
// MÓDULO DE RELOJ / PRÓXIMO JUEGO (CONFIGURACIÓN)
// =========================================
const configuracionSchema = new mongoose.Schema({
    clave: { type: String, unique: true, default: "reloj_juego" },
    tiempoObjetivo: { type: Date, default: null }
});
const Configuracion = mongoose.models.Configuracion || mongoose.model('Configuracion', configuracionSchema);

app.post('/api/admin/guardar-reloj', async (req, res) => {
    try {
        const { tiempoObjetivo } = req.body;
        
        // Creamos la fecha interpretando el string del input local como hora de Argentina
        // El input manda algo tipo "2026-12-06T05:00"
        const fechaLocal = new Date(tiempoObjetivo);

        await Configuracion.findOneAndUpdate(
            { clave: "reloj_juego" },
            { tiempoObjetivo: fechaLocal },
            { upsert: true, new: true }
        );
        console.log(`⏰ Reloj del próximo juego programado para: ${tiempoObjetivo} (Local)`);
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 SERVIDOR CENTRAL SANTUA ACTIVO EN PUERTO ${PORT}`);
});


// --- HISTORIAL PÚBLICO DE CLICS (ÚNICOS POR NÚMERO) ---
const historialClicSchema = new mongoose.Schema({
    numeroClic: { type: Number, unique: true, required: true, index: true },
    email: { type: String, required: true },
    username: { type: String, default: "Usuario" },
    foto: { type: String, default: "" },
    redSocial: { type: String, default: "" },
    fecha: { type: Date, default: Date.now }
});
const HistorialClic = mongoose.models.HistorialClic || mongoose.model('HistorialClic', historialClicSchema);

// Consultar últimos 1000 clics o un rango específico (ej: 500 a 700, 10500 a 11500)
app.get('/api/juego/historial', async (req, res) => {
    try {
        const desdeRaw = req.query.desde;
        const hastaRaw = req.query.hasta;
        const limiteMax = 1000;

        let filtro = {};
        let orden = { numeroClic: -1 };
        let limite = limiteMax;

        if (desdeRaw !== undefined && desdeRaw !== '' || hastaRaw !== undefined && hastaRaw !== '') {
            const desde = desdeRaw !== undefined && desdeRaw !== '' ? Math.max(1, parseInt(desdeRaw, 10)) : 1;
            const hasta = hastaRaw !== undefined && hastaRaw !== '' ? Math.max(desde, parseInt(hastaRaw, 10)) : desde + limiteMax - 1;

            if (!Number.isNaN(desde) && !Number.isNaN(hasta)) {
                filtro = { numeroClic: { $gte: desde, $lte: hasta } };
                orden = { numeroClic: 1 };
                limite = Math.min(hasta - desde + 1, limiteMax);
            }
        }

        const registros = await HistorialClic.find(filtro).sort(orden).limit(limite).lean();

        // Enriquecer con foto/redSocial actual si el usuario editó su perfil después
        const emails = [...new Set(registros.map(r => r.email).filter(Boolean))];
        const perfiles = await ClickUser.find({ email: { $in: emails } }).select('email username foto redSocial').lean();
        const mapaPerfiles = new Map(perfiles.map(p => [p.email, p]));

        const items = registros.map(r => {
            const p = mapaPerfiles.get(r.email);
            return {
                numeroClic: r.numeroClic,
                username: (p && p.username) || r.username || 'Usuario',
                foto: (p && p.foto) || r.foto || '',
                redSocial: (p && p.redSocial) || r.redSocial || '',
                fecha: r.fecha
            };
        });

        res.json({ success: true, items, totalDevueltos: items.length });
    } catch (e) {
        console.error("Error consultando historial de clics:", e);
        res.status(500).json({ success: false, error: e.message });
    }
});