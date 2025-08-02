// Import modul yang dibutuhkan
import express from 'express';
import { engine } from 'express-handlebars';
import bodyParser from 'body-parser';
import pg from 'pg'; // Import library PostgreSQL
import path from 'path'; // Import modul path
import { fileURLToPath } from 'url'; // Untuk __dirname di ES Modules
import { dirname } from 'path'; // Untuk __dirname di ES Modules
import multer from 'multer'; // Import library Multer
import session from 'express-session'; // Import express-session

// Tentukan __dirname secara manual untuk ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Inisialisasi aplikasi Express
const app = express();
const port = 3000;


// Konfigurasi koneksi database PostgreSQL
// Sesuaikan dengan kredensial database Anda
const dbConfig = {
    user: 'postgres', // Ganti dengan username database Anda
    host: 'localhost',    // Ganti jika database Anda di host lain
    database: 'final_task', // Ganti dengan nama database Anda
    password: '12345', // Ganti dengan password database Anda
    port: 5432,           // Port default PostgreSQL
};

const pool = new pg.Pool(dbConfig); // Buat pool koneksi untuk efisiensi

// Fungsi untuk menginisialisasi database (membuat tabel jika belum ada)
async function initializeDatabase() {
    try {
        const client = await pool.connect();
        await client.query(`
            CREATE TABLE IF NOT EXISTS projects (
                id SERIAL PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                start_date DATE NOT NULL,
                end_date DATE NOT NULL,
                description TEXT,
                tech1 BOOLEAN DEFAULT FALSE,
                tech2 BOOLEAN DEFAULT FALSE,
                tech3 BOOLEAN DEFAULT FALSE,
                tech4 BOOLEAN DEFAULT FALSE,
                image TEXT -- Menyimpan gambar dalam format Base64
            );
        `);
        console.log('Tabel "projects" berhasil dibuat atau sudah ada.');
        client.release(); // Lepaskan klien kembali ke pool
    } catch (err) {
        console.error('Error saat menginisialisasi database:', err);
    }
}

// Panggil fungsi inisialisasi database saat aplikasi dimulai
initializeDatabase();

// Konfigurasi Handlebars sebagai view engine
app.engine('hbs', engine({
    extname: '.hbs', // Ekstensi file template
    defaultLayout: 'main', // Layout default yang akan digunakan
    layoutsDir: path.join(__dirname, 'views', 'layouts') // Direktori untuk layout
}));
app.set('view engine', 'hbs'); // Atur Handlebars sebagai view engine
app.set('views', path.join(__dirname, 'views')); // Atur direktori untuk file views

// Middleware untuk menyajikan file statis (CSS, JS, gambar) dari folder 'public'
app.use(express.static(path.join(__dirname, 'public')));

// Konfigurasi express-session middleware
app.use(session({
    secret: 'supersecretkey', // Ganti dengan string rahasia yang kuat untuk produksi
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false } // Set secure: true jika menggunakan HTTPS
}));

// Middleware untuk mengurai body dari request HTTP
app.use(bodyParser.urlencoded({ extended: true, limit: '100mb' }));
app.use(bodyParser.json({ limit: '100mb' }));

// Konfigurasi Multer: kita tidak perlu menyimpan file ke disk, hanya mengurai body.
const upload = multer({ limits: { fileSize: 100 * 1024 * 1024 } }); // 100 MB

// Middleware untuk memeriksa autentikasi
function isAuthenticated(req, res, next) {
    if (req.session.loggedIn) {
        // Jika sudah login, tambahkan status login ke res.locals agar bisa diakses di template
        res.locals.loggedIn = true;
        res.locals.username = req.session.username;
        next(); // Lanjutkan ke rute yang diminta
    } else {
        res.redirect('/login'); // Redirect ke halaman login jika belum login
    }
}

// --- ROUTES ---

// Rute untuk menampilkan halaman login
app.get('/login', (req, res) => {
    // Render halaman login, bisa dengan pesan error jika ada
    res.render('login', { errorMessage: req.query.error });
});

// Rute untuk menangani submit form login
app.post('/login', upload.none(), (req, res) => {
    const { username, password } = req.body;

    // Kredensial hardcoded untuk demonstrasi
    if (username === 'aldi' && password === '12345') {
        req.session.loggedIn = true; // Set status login di sesi
        req.session.username = username; // Simpan username di sesi
        res.redirect('/'); // Redirect ke halaman utama (My Project)
    } else {
        res.redirect('/login?error=Invalid username or password'); // Redirect kembali dengan pesan error
    }
});

// Rute untuk logout
app.get('/logout', (req, res) => {
    req.session.destroy(err => {
        if (err) {
            console.error('Error destroying session:', err);
            return res.status(500).send('Could not log out.');
        }
        res.redirect('/login'); // Redirect ke halaman login setelah logout
    });
});

// Terapkan middleware autentikasi ke semua rute yang dilindungi
app.use(['/', '/project/:id', '/project/edit/:id', '/project/update/:id', '/project/delete/:id'], isAuthenticated);

// Rute untuk halaman utama (daftar proyek dan form tambah proyek) - dilindungi
app.get('/', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM projects ORDER BY id DESC');
        const projects = result.rows.map(project => ({
            ...project,
            image: project.image || '' // Jika project.image null, gunakan string kosong
        }));
        res.render('index', { projects: projects });
    } catch (err) {
        console.error('Error saat mengambil proyek:', err);
        res.status(500).send('Error saat mengambil proyek.');
    }
});

// Rute untuk menangani penambahan proyek baru - dilindungi
app.post('/project', upload.any(), async (req, res) => {
    const { name, startDate, endDate, description, tech1, tech2, tech3, tech4, image } = req.body;

    console.log('\n--- Backend (Add Project) ---');
    console.log('Menerima req.body:', req.body);
    console.log('Nilai image dari req.body:', image ? image.substring(0, 50) + '...' : 'Kosong');
    console.log('Ukuran image (karakter):', image ? image.length : 0);

    try {
        await pool.query(
            `INSERT INTO projects (name, start_date, end_date, description, tech1, tech2, tech3, tech4, image)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [
                name,
                startDate,
                endDate,
                description,
                tech1 === 'on' ? true : false,
                tech2 === 'on' ? true : false,
                tech3 === 'on' ? true : false,
                tech4 === 'on' ? true : false,
                image
            ]
        );
        console.log('Proyek berhasil ditambahkan ke database.');
        res.redirect('/');
    } catch (err) {
        console.error('Error saat menambahkan proyek ke database:', err.message);
        console.error('SQL State:', err.code);
        res.status(500).send('Error saat menambahkan proyek.');
    }
});

// Rute untuk menampilkan detail proyek - dilindungi
app.get('/project/:id', async (req, res) => {
    const projectId = parseInt(req.params.id);
    try {
        const result = await pool.query('SELECT * FROM projects WHERE id = $1', [projectId]);
        const project = result.rows[0];

        if (project) {
            project.image = project.image || '';
            res.render('detail', { project: project });
        } else {
            res.status(404).send('Project not found');
        }
    } catch (err) {
        console.error('Error saat mengambil detail proyek:', err);
        res.status(500).send('Error saat mengambil detail proyek.');
    }
});

// Rute untuk menampilkan form edit proyek - dilindungi
app.get('/project/edit/:id', async (req, res) => {
    const projectId = parseInt(req.params.id);
    try {
        const result = await pool.query('SELECT * FROM projects WHERE id = $1', [projectId]);
        const project = result.rows[0];

        if (project) {
            project.image = project.image || '';
            res.render('edit', { project: project });
        } else {
            res.status(404).send('Project not found for editing');
        }
    } catch (err) {
        console.error('Error saat mengambil proyek untuk diedit:', err);
        res.status(500).send('Error saat mengambil proyek untuk diedit.');
    }
});

// Rute untuk menangani update proyek - dilindungi
app.post('/project/update/:id', upload.any(), async (req, res) => {
    const projectId = parseInt(req.params.id);
    const { name, startDate, endDate, description, tech1, tech2, tech3, tech4, image } = req.body;

    console.log('\n--- Backend (Update Project) ---');
    console.log('Menerima req.body:', req.body);
    console.log('Nilai image dari req.body:', image ? image.substring(0, 50) + '...' : 'Kosong');
    console.log('Ukuran image (karakter):', image ? image.length : 0);

    try {
        await pool.query(
            `UPDATE projects
             SET name = $1, start_date = $2, end_date = $3, description = $4,
                 tech1 = $5, tech2 = $6, tech3 = $7, tech4 = $8, image = $9
             WHERE id = $10`,
            [
                name,
                startDate,
                endDate,
                description,
                tech1 === 'on' ? true : false,
                tech2 === 'on' ? true : false,
                tech3 === 'on' ? true : false,
                tech4 === 'on' ? true : false,
                image,
                projectId
            ]
        );
        console.log('Proyek berhasil diperbarui di database.');
        res.redirect('/');
    } catch (err) {
        console.error('Error saat memperbarui proyek di database:', err.message);
        console.error('SQL State:', err.code);
        res.status(500).send('Error saat memperbarui proyek.');
    }
});

// Rute untuk menangani penghapusan proyek - dilindungi
app.post('/project/delete/:id', async (req, res) => {
    const projectId = parseInt(req.params.id);
    try {
        const result = await pool.query('DELETE FROM projects WHERE id = $1 RETURNING id', [projectId]);
        if (result.rowCount > 0) {
            res.redirect('/');
        } else {
            res.status(404).send('Project not found for deletion');
        }
    } catch (err) {
        console.error('Error saat menghapus proyek:', err);
        res.status(500).send('Error saat menghapus proyek.');
    }
});

// Mulai server
app.listen(port, () => {
    console.log(`Server berjalan di http://localhost:${port}`);
});
