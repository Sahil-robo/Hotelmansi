import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";

// Ensure assets copy to public folder for robust static serving
function ensureAssets() {
  const srcDir = path.join(process.cwd(), "src", "assets", "images");
  const destDir = path.join(process.cwd(), "public", "assets", "images");

  if (fs.existsSync(srcDir)) {
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    const files = fs.readdirSync(srcDir);
    for (const file of files) {
      const srcFile = path.join(srcDir, file);
      const destFile = path.join(destDir, file);
      let shouldCopy = false;
      if (!fs.existsSync(destFile)) {
        shouldCopy = true;
      } else {
        const srcStat = fs.statSync(srcFile);
        const destStat = fs.statSync(destFile);
        if (srcStat.mtimeMs > destStat.mtimeMs) {
          shouldCopy = true;
        }
      }
      if (shouldCopy) {
        try {
          fs.copyFileSync(srcFile, destFile);
          console.log(`Copied asset: ${file} to public/assets/images/`);
        } catch (err) {
          console.error(`Failed to copy asset ${file}:`, err);
        }
      }
    }
  }
}

ensureAssets();

// Local types locally defined to avoid double pathing
interface Review {
  id: string;
  name: string;
  rating: number;
  message: string;
  status: 'pending' | 'approved';
  createdAt: string;
}

interface ContactMessage {
  id: string;
  name: string;
  email?: string;
  phone: string;
  message: string;
  date: string;
}

const app = express();
const PORT = 3000;

app.use(express.json());

// Create data directory if it doesn't exist
const DATA_DIR = path.join(process.cwd(), "data");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const REVIEWS_FILE = path.join(DATA_DIR, "reviews.json");
const MESSAGES_FILE = path.join(DATA_DIR, "messages.json");

// Default initial reviews to ensure a luxury pre-populated system
const DEFAULT_REVIEWS: Review[] = [
  {
    id: "default-1",
    name: "Kirit Patel",
    rating: 5,
    message: "The finest open-air dining in Palitana. The garden atmosphere under the warm hanging lights is absolutely calming. We celebrated our daughter's birthday in their banquet space—spotless service and incredible Kathiyawadi flavors!",
    status: "approved",
    createdAt: new Date().toISOString()
  },
  {
    id: "default-2",
    name: "Dr. Devika Trivedi",
    rating: 5,
    message: "Hotel Mansi is a beautifully designed oasis on Bhavnagar Road near Satua Baba School. Dining open-air with the fountain playing nearby and gentle music created an unforgettable, peaceful evening. The hygiene is top-notch.",
    status: "approved",
    createdAt: new Date().toISOString()
  },
  {
    id: "default-3",
    name: "Aarav Shah",
    rating: 5,
    message: "Extremely spacious garden and gorgeous banquet setup. We had a large gathering of 150 people and every single dish was served piping hot with wonderful hospitality. The paneer tikka masala and butter kulcha are legendary!",
    status: "approved",
    createdAt: new Date().toISOString()
  },
  {
    id: "default-4",
    name: "Nandini Rao",
    rating: 5,
    message: "A perfect blend of modern minimalism and premium garden dining. The aesthetic lighting makes it feel like a luxury resort. Ideal for family weekends in Palitana.",
    status: "approved",
    createdAt: new Date().toISOString()
  }
];

// Helper to read reviews
function readReviews(): Review[] {
  try {
    if (!fs.existsSync(REVIEWS_FILE)) {
      fs.writeFileSync(REVIEWS_FILE, JSON.stringify(DEFAULT_REVIEWS, null, 2));
      return DEFAULT_REVIEWS;
    }
    const data = fs.readFileSync(REVIEWS_FILE, "utf-8");
    return JSON.parse(data);
  } catch (error) {
    console.error("Error reading reviews, falling back to cache:", error);
    return DEFAULT_REVIEWS;
  }
}

// Helper to write reviews
function writeReviews(reviews: Review[]) {
  try {
    fs.writeFileSync(REVIEWS_FILE, JSON.stringify(reviews, null, 2));
  } catch (e) {
    console.error("Error writing reviews:", e);
  }
}

// Helper to read contact messages
function readMessages(): ContactMessage[] {
  try {
    if (!fs.existsSync(MESSAGES_FILE)) {
      fs.writeFileSync(MESSAGES_FILE, JSON.stringify([], null, 2));
      return [];
    }
    const data = fs.readFileSync(MESSAGES_FILE, "utf-8");
    return JSON.parse(data);
  } catch (error) {
    console.error("Error reading messages:", error);
    return [];
  }
}

// Helper to write messages
function writeMessages(messages: ContactMessage[]) {
  try {
    fs.writeFileSync(MESSAGES_FILE, JSON.stringify(messages, null, 2));
  } catch (e) {
    console.error("Error writing messages:", e);
  }
}

// Simple Admin Secret Code validation (Mansi2026Secret!)
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Mansi2026Secret!";
const ADMIN_TOKEN = "MansiAdminBearerToken2026";

// Auth middleware
const checkAdminAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const authHeader = req.headers.authorization;
  if (authHeader === `Bearer ${ADMIN_TOKEN}`) {
    next();
  } else {
    res.status(401).json({ error: "Unauthorized access" });
  }
};

// API: Admin Login
app.post("/api/admin/login", (req, res) => {
  const { password } = req.body;
  if (password === ADMIN_PASSWORD) {
    res.json({ token: ADMIN_TOKEN, success: true });
  } else {
    res.status(401).json({ error: "Incorrect password. Please try again.", success: false });
  }
});

// API: Get Reviews
app.get("/api/reviews", (req, res) => {
  const reviews = readReviews();
  const authHeader = req.headers.authorization;
  
  if (authHeader === `Bearer ${ADMIN_TOKEN}`) {
    // Admin gets all reviews (approved & pending) sorted by newest
    const sorted = [...reviews].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json(sorted);
  } else {
    // Regular users get only approved reviews
    const approved = reviews.filter(r => r.status === "approved");
    const sorted = [...approved].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json(sorted);
  }
});

// API: Submit a Review
app.post("/api/reviews", (req, res) => {
  const { name, rating, message } = req.body;
  
  if (!name || !rating || !message) {
    return res.status(400).json({ error: "Name, rating, and message are required." });
  }
  
  const parsedRating = Number(rating);
  if (isNaN(parsedRating) || parsedRating < 1 || parsedRating > 5) {
    return res.status(400).json({ error: "Rating must be between 1 and 5." });
  }

  const reviews = readReviews();
  const newReview: Review = {
    id: `rev-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    name: name.trim(),
    rating: parsedRating,
    message: message.trim(),
    status: "approved", // Set to approved by default for instant local count & live listing
    createdAt: new Date().toISOString()
  };

  reviews.push(newReview);
  writeReviews(reviews);
  
  res.status(201).json({ 
    success: true, 
    review: newReview,
    message: "Thank you! Your dining review has been successfully registered and counted on our listing."
  });
});

// API: Approve a Review
app.post("/api/reviews/:id/approve", checkAdminAuth, (req, res) => {
  const { id } = req.params;
  const reviews = readReviews();
  const index = reviews.findIndex(r => r.id === id);
  
  if (index === -1) {
    return res.status(404).json({ error: "Review not found" });
  }
  
  reviews[index].status = "approved";
  writeReviews(reviews);
  
  res.json({ success: true, review: reviews[index] });
});

// API: Delete a Review
app.delete("/api/reviews/:id", checkAdminAuth, (req, res) => {
  const { id } = req.params;
  const reviews = readReviews();
  const filtered = reviews.filter(r => r.id !== id);
  
  if (reviews.length === filtered.length) {
    return res.status(404).json({ error: "Review not found" });
  }
  
  writeReviews(filtered);
  res.json({ success: true, message: "Review deleted successfully" });
});

// API: Submit Contact Form
app.post("/api/contact", (req, res) => {
  const { name, phone, email, message } = req.body;
  
  if (!name || !phone || !message) {
    return res.status(400).json({ error: "Name, phone number, and message are required." });
  }

  const messages = readMessages();
  const newMessage: ContactMessage = {
    id: `msg-${Date.now()}`,
    name: name.trim(),
    phone: phone.trim(),
    email: email ? email.trim() : undefined,
    message: message.trim(),
    date: new Date().toISOString()
  };

  messages.push(newMessage);
  writeMessages(messages);

  res.status(201).json({ 
    success: true, 
    message: "Thank you for reaching out! We will contact you shortly." 
  });
});

// API: Get Contact Messages (Admin only)
app.get("/api/contact", checkAdminAuth, (req, res) => {
  const messages = readMessages();
  const sorted = [...messages].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  res.json(sorted);
});

// Vite Middleware & Static Server Configuration
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error("Vite server start failed:", err);
});
