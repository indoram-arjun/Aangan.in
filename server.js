const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, "data");
const PROFILE_PICTURES_DIR = path.join(DATA_DIR, "profile-pictures");
const POST_IMAGES_DIR = path.join(DATA_DIR, "post-images");
const POSTS_FILE = path.join(DATA_DIR, "posts.json");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const SESSIONS_FILE = path.join(DATA_DIR, "sessions.json");
const NOTIFICATIONS_FILE = path.join(DATA_DIR, "notifications.json");
const USERS_EXCEL_FILE = path.join(DATA_DIR, "users-excel.xls");
const liveClients = new Set();

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif"
};

function ensureStorage() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(PROFILE_PICTURES_DIR)) {
    fs.mkdirSync(PROFILE_PICTURES_DIR, { recursive: true });
  }

  if (!fs.existsSync(POST_IMAGES_DIR)) {
    fs.mkdirSync(POST_IMAGES_DIR, { recursive: true });
  }

  if (!fs.existsSync(POSTS_FILE)) {
    fs.writeFileSync(POSTS_FILE, "[]", "utf8");
  }

  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, "[]", "utf8");
  }

  if (!fs.existsSync(SESSIONS_FILE)) {
    fs.writeFileSync(SESSIONS_FILE, "{}", "utf8");
  }

  if (!fs.existsSync(NOTIFICATIONS_FILE)) {
    fs.writeFileSync(NOTIFICATIONS_FILE, "[]", "utf8");
  }

  if (!fs.existsSync(USERS_EXCEL_FILE)) {
    writeUsersExcel([]);
  }
}

function readJson(filePath, fallback) {
  ensureStorage();
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    return fallback;
  }
}

function writeJson(filePath, data) {
  ensureStorage();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
}

function readPosts() {
  return readJson(POSTS_FILE, []);
}

function writePosts(posts) {
  writeJson(POSTS_FILE, posts);
}

function readUsers() {
  return readJson(USERS_FILE, []);
}

function writeUsers(users) {
  writeJson(USERS_FILE, users);
  writeUsersExcel(users);
}

function readSessions() {
  return readJson(SESSIONS_FILE, {});
}

function writeSessions(sessions) {
  writeJson(SESSIONS_FILE, sessions);
}

function readNotifications() {
  return readJson(NOTIFICATIONS_FILE, []);
}

function writeNotifications(notifications) {
  writeJson(NOTIFICATIONS_FILE, notifications);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function writeUsersExcel(users) {
  const headers = [
    "User ID",
    "Name",
    "Email",
    "Mobile Number",
    "Location",
    "Handle",
    "Bio",
    "Followers",
    "Following",
    "IP Address",
    "System Name",
    "System Type",
    "Source Link",
    "Privacy Consent",
    "Signup Timestamp",
    "Profile DP"
  ];

  const rows = users.map((user) => [
    user.id,
    user.name,
    user.email,
    user.mobile,
    user.location,
    user.handle || "",
    user.bio || "",
    listValue(user.followers).length,
    listValue(user.following).length,
    user.ipAddress,
    user.systemName,
    user.systemType,
    user.sourceLink,
    user.privacyConsent ? "Yes" : "No",
    user.formattedSignupTime,
    user.profileImagePath || ""
  ]);

  const tableHeaders = headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("");
  const tableRows = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`)
    .join("\n");

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    table { border-collapse: collapse; font-family: Arial, sans-serif; }
    th, td { border: 1px solid #999; padding: 8px; white-space: nowrap; }
    th { background: #edf4ff; font-weight: bold; }
  </style>
</head>
<body>
  <table>
    <thead><tr>${tableHeaders}</tr></thead>
    <tbody>${tableRows}</tbody>
  </table>
</body>
</html>`;

  fs.writeFileSync(USERS_EXCEL_FILE, html, "utf8");
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function parseBody(req, limitBytes = 5_000_000) {
  return new Promise((resolve, reject) => {
    let body = "";

    req.on("data", (chunk) => {
      body += chunk;

      if (Buffer.byteLength(body) > limitBytes) {
        req.destroy();
        reject(new Error("Request body is too large"));
      }
    });

    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });

    req.on("error", reject);
  });
}

function getSafeFilePath(baseDir, urlPath, fallbackFile = "") {
  const requestedPath = urlPath === "/" && fallbackFile ? `/${fallbackFile}` : urlPath;
  const decodedPath = decodeURIComponent(requestedPath);
  const filePath = path.normalize(path.join(baseDir, decodedPath));
  const relativePath = path.relative(baseDir, filePath);

  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    return null;
  }

  return filePath;
}

function serveFile(req, res, baseDir, urlPath, fallbackFile = "") {
  const filePath = getSafeFilePath(baseDir, urlPath, fallbackFile);

  if (!filePath) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("File not found");
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": mimeTypes[extension] || "application/octet-stream" });
    res.end(content);
  });
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  serveFile(req, res, PUBLIC_DIR, url.pathname, "index.html");
}

function serveProfilePicture(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const picturePath = url.pathname.replace("/profile-pictures", "");
  serveFile(req, res, PROFILE_PICTURES_DIR, picturePath);
}

function servePostImage(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const imagePath = url.pathname.replace("/post-images", "");
  serveFile(req, res, POST_IMAGES_DIR, imagePath);
}

function normalizeIpAddress(req) {
  const forwardedFor = req.headers["x-forwarded-for"];
  const rawIp = Array.isArray(forwardedFor)
    ? forwardedFor[0]
    : forwardedFor || req.socket.remoteAddress || "";
  return String(rawIp).split(",")[0].trim().replace("::ffff:", "");
}

function detectSystemInfo(req) {
  const userAgent = String(req.headers["user-agent"] || "Unknown");
  const platform = String(req.headers["sec-ch-ua-platform"] || "").replaceAll('"', "");
  const loweredAgent = userAgent.toLowerCase();

  let systemType = "Desktop";
  if (/ipad|tablet/.test(loweredAgent)) {
    systemType = "Tablet";
  } else if (/mobile|android|iphone/.test(loweredAgent)) {
    systemType = "Mobile";
  }

  let osName = platform || "Unknown OS";
  if (!platform) {
    if (loweredAgent.includes("windows")) osName = "Windows";
    else if (loweredAgent.includes("android")) osName = "Android";
    else if (loweredAgent.includes("iphone") || loweredAgent.includes("ipad")) osName = "iOS";
    else if (loweredAgent.includes("mac os")) osName = "macOS";
    else if (loweredAgent.includes("linux")) osName = "Linux";
  }

  let browserName = "Browser";
  if (loweredAgent.includes("edg/")) browserName = "Edge";
  else if (loweredAgent.includes("chrome/")) browserName = "Chrome";
  else if (loweredAgent.includes("firefox/")) browserName = "Firefox";
  else if (loweredAgent.includes("safari/")) browserName = "Safari";

  return {
    systemName: `${browserName} on ${osName}`,
    systemType,
    userAgent
  };
}

function formatTimestamp(date) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    hour12: true,
    timeZone: "Asia/Kolkata"
  }).format(date);
}

function createUserId() {
  const datePart = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date()).replaceAll("-", "");
  const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `USR-${datePart}-${randomPart}`;
}

function createEntityId(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
}

function listValue(value) {
  return Array.isArray(value) ? value : [];
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
  return { salt, hash };
}

function verifyPassword(password, user) {
  const { hash } = hashPassword(password, user.passwordSalt);
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(user.passwordHash, "hex"));
}

function createSession(userId) {
  const sessions = readSessions();
  const token = crypto.randomBytes(32).toString("hex");

  sessions[token] = {
    userId,
    createdAt: new Date().toISOString()
  };

  writeSessions(sessions);
  return token;
}

function getToken(req) {
  const authorization = String(req.headers.authorization || "");
  if (!authorization.startsWith("Bearer ")) {
    return "";
  }

  return authorization.slice("Bearer ".length).trim();
}

function getAuthenticatedUserFromToken(token) {
  if (!token) {
    return { user: null, token: "" };
  }

  const sessions = readSessions();
  const session = sessions[token];
  if (!session) {
    return { user: null, token: "" };
  }

  const user = readUsers().find((currentUser) => currentUser.id === session.userId);
  return { user, token };
}

function publicUser(user) {
  if (!user) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    mobile: user.mobile,
    location: user.location,
    handle: user.handle || "",
    bio: user.bio || "",
    followerCount: listValue(user.followers).length,
    followingCount: listValue(user.following).length,
    followingIds: listValue(user.following),
    profileImageUrl: user.profileImagePath ? `/profile-pictures/${path.basename(user.profileImagePath)}` : "",
    formattedSignupTime: user.formattedSignupTime
  };
}

function publicAuthor(user) {
  if (!user) {
    return {
      id: "",
      name: "Aangan User",
      handle: "",
      location: "",
      bio: "",
      profileImageUrl: ""
    };
  }

  return {
    id: user.id,
    name: user.name,
    handle: user.handle || "",
    location: user.location,
    bio: user.bio || "",
    followerCount: listValue(user.followers).length,
    followingCount: listValue(user.following).length,
    profileImageUrl: user.profileImagePath ? `/profile-pictures/${path.basename(user.profileImagePath)}` : ""
  };
}

function createNotification({ toUserId, fromUserId, type, postId = "", message }) {
  if (!toUserId || !fromUserId || toUserId === fromUserId) {
    return null;
  }

  const notifications = readNotifications();
  const now = new Date();
  const notification = {
    id: createEntityId("NOTE"),
    toUserId,
    fromUserId,
    type,
    postId,
    message,
    read: false,
    createdAt: now.toISOString(),
    formattedCreatedAt: formatTimestamp(now)
  };

  notifications.unshift(notification);
  writeNotifications(notifications.slice(0, 1000));
  sendLiveEvent("notification-updated", { userId: toUserId });
  return notification;
}

function publicNotification(notification, users) {
  const fromUser = users.find((user) => user.id === notification.fromUserId);

  return {
    id: notification.id,
    type: notification.type,
    postId: notification.postId,
    message: notification.message,
    read: Boolean(notification.read),
    createdAt: notification.createdAt,
    formattedCreatedAt: notification.formattedCreatedAt,
    from: publicAuthor(fromUser)
  };
}

function getAuthenticatedUser(req) {
  return getAuthenticatedUserFromToken(getToken(req));
}

function requireAuth(req, res) {
  const auth = getAuthenticatedUser(req);

  if (!auth.user) {
    sendJson(res, 401, { message: "Please login first." });
    return null;
  }

  return auth;
}

function sendLiveEvent(type, payload = {}) {
  const data = JSON.stringify({
    type,
    ...payload,
    at: new Date().toISOString()
  });

  for (const client of liveClients) {
    try {
      client.write(`event: ${type}\n`);
      client.write(`data: ${data}\n\n`);
    } catch (error) {
      liveClients.delete(client);
    }
  }
}

function handleEvents(req, res, url) {
  const token = url.searchParams.get("token") || getToken(req);
  const auth = getAuthenticatedUserFromToken(token);

  if (!auth.user) {
    sendJson(res, 401, { message: "Please login first." });
    return;
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no"
  });

  res.write(`event: connected\n`);
  res.write(`data: ${JSON.stringify({ type: "connected", at: new Date().toISOString() })}\n\n`);

  liveClients.add(res);
  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch (error) {
      clearInterval(heartbeat);
      liveClients.delete(res);
    }
  }, 25000);

  req.on("close", () => {
    clearInterval(heartbeat);
    liveClients.delete(res);
  });
}

function parseImageData(imageData) {
  const match = String(imageData || "").match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/);

  if (!match) {
    return null;
  }

  const extension = match[1] === "jpeg" ? "jpg" : match[1];
  const buffer = Buffer.from(match[2], "base64");
  return { extension, buffer };
}

function saveImageFromDataUrl(imageData, targetDir, fileNameBase) {
  const parsedImage = parseImageData(imageData);
  if (!parsedImage) {
    return null;
  }

  if (parsedImage.buffer.length > 5_000_000) {
    const error = new Error("Image size 5 MB se kam honi chahiye.");
    error.statusCode = 400;
    throw error;
  }

  const fileName = `${fileNameBase}.${parsedImage.extension}`;
  const filePath = path.join(targetDir, fileName);
  fs.writeFileSync(filePath, parsedImage.buffer);
  return filePath;
}

function enrichPost(post, users, viewerId) {
  const author = users.find((user) => user.id === post.authorId);
  const sparks = Array.isArray(post.sparks) ? post.sparks : [];
  const baats = Array.isArray(post.baats) ? post.baats : [];

  return {
    id: post.id,
    text: post.text,
    mood: post.mood || "Open",
    imageUrl: post.imagePath ? `/post-images/${path.basename(post.imagePath)}` : "",
    author: publicAuthor(author),
    sparkCount: sparks.length,
    baatCount: baats.length,
    sparkedByMe: sparks.includes(viewerId),
    canDelete: post.authorId === viewerId,
    createdAt: post.createdAt,
    formattedCreatedAt: post.formattedCreatedAt,
    baats: baats.map((baat) => {
      const baatAuthor = users.find((user) => user.id === baat.authorId);
      return {
        id: baat.id,
        text: baat.text,
        author: publicAuthor(baatAuthor),
        createdAt: baat.createdAt,
        formattedCreatedAt: baat.formattedCreatedAt
      };
    })
  };
}

function filterPosts(posts, users, searchText, scope, viewerId) {
  const query = searchText.trim().toLowerCase();
  let filteredPosts = [...posts];

  if (scope === "mine") {
    filteredPosts = filteredPosts.filter((post) => post.authorId === viewerId);
  }

  if (scope === "following") {
    const viewer = users.find((user) => user.id === viewerId);
    const following = listValue(viewer?.following);
    filteredPosts = filteredPosts.filter((post) => post.authorId === viewerId || following.includes(post.authorId));
  }

  if (!query) {
    return filteredPosts;
  }

  return filteredPosts.filter((post) => {
    const author = users.find((user) => user.id === post.authorId);
    const commentsText = (post.baats || []).map((baat) => baat.text).join(" ");
    const haystack = [
      post.text,
      post.mood,
      commentsText,
      author?.name,
      author?.handle,
      author?.location
    ].join(" ").toLowerCase();

    return haystack.includes(query);
  });
}

async function handleSignup(req, res) {
  try {
    const body = await parseBody(req);
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const location = String(body.location || "").trim();
    const mobile = String(body.mobile || "").trim();
    const privacyConsent = Boolean(body.privacyConsent);
    const sourceLink = String(body.currentLink || req.headers.referer || "").trim();

    if (!name || !email || !password || !location || !mobile) {
      sendJson(res, 400, { message: "Name, email, password, location and mobile number required." });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      sendJson(res, 400, { message: "Please enter a valid email address." });
      return;
    }

    if (password.length < 6) {
      sendJson(res, 400, { message: "Password kam se kam 6 characters ka hona chahiye." });
      return;
    }

    if (!privacyConsent) {
      sendJson(res, 400, { message: "Privacy consent required hai." });
      return;
    }

    const users = readUsers();
    if (users.some((user) => user.email === email)) {
      sendJson(res, 409, { message: "Ye email already registered hai. Login karein." });
      return;
    }

    const now = new Date();
    const passwordResult = hashPassword(password);
    const systemInfo = detectSystemInfo(req);
    const user = {
      id: createUserId(),
      name,
      email,
      mobile,
      location,
      handle: "",
      bio: "",
      followers: [],
      following: [],
      passwordSalt: passwordResult.salt,
      passwordHash: passwordResult.hash,
      ipAddress: normalizeIpAddress(req),
      systemName: systemInfo.systemName,
      systemType: systemInfo.systemType,
      userAgent: systemInfo.userAgent,
      sourceLink,
      privacyConsent,
      signupTime: now.toISOString(),
      formattedSignupTime: formatTimestamp(now),
      profileImagePath: ""
    };

    users.push(user);
    writeUsers(users);

    const token = createSession(user.id);
    sendJson(res, 201, {
      message: "Signup successful.",
      token,
      user: publicUser(user),
      excelFile: "data/users-excel.xls"
    });
  } catch (error) {
    sendJson(res, 400, { message: "Invalid signup request." });
  }
}

async function handleLogin(req, res) {
  try {
    const body = await parseBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const user = readUsers().find((currentUser) => currentUser.email === email);

    if (!user || !verifyPassword(password, user)) {
      sendJson(res, 401, { message: "Email ya password galat hai." });
      return;
    }

    const token = createSession(user.id);
    sendJson(res, 200, {
      message: "Login successful.",
      token,
      user: publicUser(user)
    });
  } catch (error) {
    sendJson(res, 400, { message: "Invalid login request." });
  }
}

function handleLogout(req, res) {
  const token = getToken(req);
  const sessions = readSessions();

  if (token && sessions[token]) {
    delete sessions[token];
    writeSessions(sessions);
  }

  sendJson(res, 200, { message: "Logout successful." });
}

async function handleProfileUpdate(req, res) {
  const auth = requireAuth(req, res);
  if (!auth) return;

  try {
    const body = await parseBody(req);
    const name = String(body.name || "").trim();
    const location = String(body.location || "").trim();
    const handle = String(body.handle || "").trim().toLowerCase().replace(/^@/, "");
    const bio = String(body.bio || "").trim();

    if (!name || !location) {
      sendJson(res, 400, { message: "Name aur location required hai." });
      return;
    }

    if (handle && !/^[a-z0-9_]{3,24}$/.test(handle)) {
      sendJson(res, 400, { message: "Handle 3-24 letters, numbers ya underscore ka hona chahiye." });
      return;
    }

    if (bio.length > 160) {
      sendJson(res, 400, { message: "Bio 160 characters se chhoti honi chahiye." });
      return;
    }

    const users = readUsers();
    const handleTaken = handle && users.some((user) => user.id !== auth.user.id && user.handle === handle);

    if (handleTaken) {
      sendJson(res, 409, { message: "Ye handle already taken hai." });
      return;
    }

    const user = users.find((currentUser) => currentUser.id === auth.user.id);
    user.name = name;
    user.location = location;
    user.handle = handle;
    user.bio = bio;
    writeUsers(users);
    sendLiveEvent("profile-updated", { userId: user.id });

    sendJson(res, 200, {
      message: "Mera Kona updated.",
      user: publicUser(user)
    });
  } catch (error) {
    sendJson(res, 400, { message: "Profile update failed." });
  }
}

async function handleProfilePicture(req, res) {
  const auth = requireAuth(req, res);
  if (!auth) return;

  try {
    const body = await parseBody(req, 8_000_000);
    const filePath = saveImageFromDataUrl(body.imageData, PROFILE_PICTURES_DIR, auth.user.id);

    if (!filePath) {
      sendJson(res, 400, { message: "Please upload a valid image file." });
      return;
    }

    const users = readUsers();
    const user = users.find((currentUser) => currentUser.id === auth.user.id);
    user.profileImagePath = filePath;
    writeUsers(users);
    sendLiveEvent("profile-updated", { userId: user.id });

    sendJson(res, 200, {
      message: "Profile picture updated.",
      user: publicUser(user)
    });
  } catch (error) {
    sendJson(res, error.statusCode || 400, { message: error.message || "Profile picture upload failed." });
  }
}

async function handleGetPosts(req, res, url) {
  const auth = requireAuth(req, res);
  if (!auth) return;

  const posts = readPosts();
  const users = readUsers();
  const searchText = url.searchParams.get("search") || "";
  const scope = url.searchParams.get("scope") || "all";
  const filteredPosts = filterPosts(posts, users, searchText, scope, auth.user.id);
  const enrichedPosts = filteredPosts.map((post) => enrichPost(post, users, auth.user.id));

  sendJson(res, 200, enrichedPosts);
}

async function handleCreatePost(req, res) {
  const auth = requireAuth(req, res);
  if (!auth) return;

  try {
    const body = await parseBody(req, 8_000_000);
    const text = String(body.text || "").trim();
    const mood = String(body.mood || "Open").trim().slice(0, 32) || "Open";

    if (!text && !body.imageData) {
      sendJson(res, 400, { message: "Drop me text ya image add karein." });
      return;
    }

    if (text.length > 800) {
      sendJson(res, 400, { message: "Drop 800 characters se chhota rakhein." });
      return;
    }

    const now = new Date();
    const postId = createEntityId("DROP");
    let imagePath = "";

    if (body.imageData) {
      imagePath = saveImageFromDataUrl(body.imageData, POST_IMAGES_DIR, postId);
      if (!imagePath) {
        sendJson(res, 400, { message: "Please upload a valid image file." });
        return;
      }
    }

    const posts = readPosts();
    const newPost = {
      id: postId,
      authorId: auth.user.id,
      text,
      mood,
      imagePath,
      sparks: [],
      baats: [],
      createdAt: now.toISOString(),
      formattedCreatedAt: formatTimestamp(now)
    };

    posts.unshift(newPost);
    writePosts(posts);
    sendLiveEvent("feed-updated", { reason: "drop-created", postId: newPost.id, userId: auth.user.id });

    sendJson(res, 201, enrichPost(newPost, readUsers(), auth.user.id));
  } catch (error) {
    sendJson(res, error.statusCode || 400, { message: error.message || "Drop save nahi hua." });
  }
}

async function handleSpark(req, res, postId) {
  const auth = requireAuth(req, res);
  if (!auth) return;

  const posts = readPosts();
  const post = posts.find((currentPost) => currentPost.id === postId);

  if (!post) {
    sendJson(res, 404, { message: "Drop nahi mila." });
    return;
  }

  post.sparks = Array.isArray(post.sparks) ? post.sparks : [];
  const sparkIndex = post.sparks.indexOf(auth.user.id);
  let sparkAdded = false;

  if (sparkIndex >= 0) {
    post.sparks.splice(sparkIndex, 1);
  } else {
    post.sparks.push(auth.user.id);
    sparkAdded = true;
  }

  writePosts(posts);
  if (sparkAdded) {
    createNotification({
      toUserId: post.authorId,
      fromUserId: auth.user.id,
      type: "spark",
      postId: post.id,
      message: `${auth.user.name} ne aapke Drop ko Spark diya.`
    });
  }
  sendLiveEvent("feed-updated", { reason: "spark-updated", postId: post.id, userId: auth.user.id });
  sendJson(res, 200, enrichPost(post, readUsers(), auth.user.id));
}

async function handleBaat(req, res, postId) {
  const auth = requireAuth(req, res);
  if (!auth) return;

  try {
    const body = await parseBody(req);
    const text = String(body.text || "").trim();

    if (!text) {
      sendJson(res, 400, { message: "Baat likhna zaroori hai." });
      return;
    }

    if (text.length > 240) {
      sendJson(res, 400, { message: "Baat 240 characters se chhoti rakhein." });
      return;
    }

    const posts = readPosts();
    const post = posts.find((currentPost) => currentPost.id === postId);

    if (!post) {
      sendJson(res, 404, { message: "Drop nahi mila." });
      return;
    }

    const now = new Date();
    post.baats = Array.isArray(post.baats) ? post.baats : [];
    post.baats.push({
      id: createEntityId("BAAT"),
      authorId: auth.user.id,
      text,
      createdAt: now.toISOString(),
      formattedCreatedAt: formatTimestamp(now)
    });

    writePosts(posts);
    createNotification({
      toUserId: post.authorId,
      fromUserId: auth.user.id,
      type: "baat",
      postId: post.id,
      message: `${auth.user.name} ne aapke Drop par Baat likhi.`
    });
    sendLiveEvent("feed-updated", { reason: "baat-created", postId: post.id, userId: auth.user.id });
    sendJson(res, 201, enrichPost(post, readUsers(), auth.user.id));
  } catch (error) {
    sendJson(res, 400, { message: "Baat save nahi hui." });
  }
}

function handleDeletePost(req, res, postId) {
  const auth = requireAuth(req, res);
  if (!auth) return;

  const posts = readPosts();
  const post = posts.find((currentPost) => currentPost.id === postId);

  if (!post) {
    sendJson(res, 404, { message: "Drop nahi mila." });
    return;
  }

  if (post.authorId !== auth.user.id) {
    sendJson(res, 403, { message: "Sirf apna Drop delete kar sakte hain." });
    return;
  }

  writePosts(posts.filter((currentPost) => currentPost.id !== postId));
  sendLiveEvent("feed-updated", { reason: "drop-deleted", postId, userId: auth.user.id });
  sendJson(res, 200, { message: "Drop removed." });
}

function handleSearchUsers(req, res, url) {
  const auth = requireAuth(req, res);
  if (!auth) return;

  const query = String(url.searchParams.get("search") || "").trim().toLowerCase();
  const users = readUsers()
    .filter((user) => user.id !== auth.user.id)
    .filter((user) => {
      if (!query) return true;
      return [user.name, user.handle, user.location, user.bio].join(" ").toLowerCase().includes(query);
    })
    .slice(0, 12)
    .map(publicAuthor);

  sendJson(res, 200, users);
}

function handleNotifications(req, res) {
  const auth = requireAuth(req, res);
  if (!auth) return;

  const users = readUsers();
  const notifications = readNotifications()
    .filter((notification) => notification.toUserId === auth.user.id)
    .slice(0, 40)
    .map((notification) => publicNotification(notification, users));

  const unreadCount = notifications.filter((notification) => !notification.read).length;
  sendJson(res, 200, { notifications, unreadCount });
}

function handleMarkNotificationsRead(req, res) {
  const auth = requireAuth(req, res);
  if (!auth) return;

  const notifications = readNotifications();
  notifications.forEach((notification) => {
    if (notification.toUserId === auth.user.id) {
      notification.read = true;
    }
  });

  writeNotifications(notifications);
  sendLiveEvent("notification-updated", { userId: auth.user.id });
  sendJson(res, 200, { message: "Notifications marked read." });
}

function handleToggleFollow(req, res, userId) {
  const auth = requireAuth(req, res);
  if (!auth) return;

  if (auth.user.id === userId) {
    sendJson(res, 400, { message: "Apne aap ko follow nahi kar sakte." });
    return;
  }

  const users = readUsers();
  const viewer = users.find((user) => user.id === auth.user.id);
  const target = users.find((user) => user.id === userId);

  if (!viewer || !target) {
    sendJson(res, 404, { message: "User nahi mila." });
    return;
  }

  viewer.following = listValue(viewer.following);
  viewer.followers = listValue(viewer.followers);
  target.followers = listValue(target.followers);
  target.following = listValue(target.following);

  const followingIndex = viewer.following.indexOf(target.id);
  let following = false;

  if (followingIndex >= 0) {
    viewer.following.splice(followingIndex, 1);
    target.followers = target.followers.filter((id) => id !== viewer.id);
  } else {
    viewer.following.push(target.id);
    if (!target.followers.includes(viewer.id)) {
      target.followers.push(viewer.id);
    }
    following = true;
  }

  writeUsers(users);

  if (following) {
    createNotification({
      toUserId: target.id,
      fromUserId: viewer.id,
      type: "follow",
      message: `${viewer.name} ne aapko follow kiya.`
    });
  }

  sendLiveEvent("profile-updated", { userId: viewer.id });
  sendLiveEvent("profile-updated", { userId: target.id });

  sendJson(res, 200, {
    following,
    user: publicAuthor(target),
    viewer: publicUser(viewer)
  });
}

function handleGetPublicUser(req, res, userId) {
  const auth = requireAuth(req, res);
  if (!auth) return;

  const users = readUsers();
  const user = users.find((currentUser) => currentUser.id === userId);

  if (!user) {
    sendJson(res, 404, { message: "User nahi mila." });
    return;
  }

  const posts = readPosts().filter((post) => post.authorId === user.id);
  const enrichedPosts = posts.map((post) => enrichPost(post, users, auth.user.id));
  const sparkTotal = posts.reduce((total, post) => total + (Array.isArray(post.sparks) ? post.sparks.length : 0), 0);
  const baatTotal = posts.reduce((total, post) => total + (Array.isArray(post.baats) ? post.baats.length : 0), 0);
  const viewerFollowing = listValue(auth.user.following);

  sendJson(res, 200, {
    user: publicAuthor(user),
    stats: {
      drops: posts.length,
      sparks: sparkTotal,
      baats: baatTotal,
      followers: listValue(user.followers).length,
      following: listValue(user.following).length
    },
    isMe: auth.user.id === user.id,
    isFollowing: viewerFollowing.includes(user.id),
    posts: enrichedPosts
  });
}

function handleGetPost(req, res, postId) {
  const auth = requireAuth(req, res);
  if (!auth) return;

  const posts = readPosts();
  const post = posts.find((currentPost) => currentPost.id === postId);

  if (!post) {
    sendJson(res, 404, { message: "Drop nahi mila." });
    return;
  }

  sendJson(res, 200, enrichPost(post, readUsers(), auth.user.id));
}

async function handleApi(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const sparkMatch = url.pathname.match(/^\/api\/posts\/([^/]+)\/spark$/);
  const baatMatch = url.pathname.match(/^\/api\/posts\/([^/]+)\/baat$/);
  const postMatch = url.pathname.match(/^\/api\/posts\/([^/]+)$/);
  const followMatch = url.pathname.match(/^\/api\/users\/([^/]+)\/follow$/);
  const userMatch = url.pathname.match(/^\/api\/users\/([^/]+)$/);

  if (url.pathname === "/api/events" && req.method === "GET") {
    handleEvents(req, res, url);
    return;
  }

  if (url.pathname === "/api/signup" && req.method === "POST") {
    await handleSignup(req, res);
    return;
  }

  if (url.pathname === "/api/login" && req.method === "POST") {
    await handleLogin(req, res);
    return;
  }

  if (url.pathname === "/api/logout" && req.method === "POST") {
    handleLogout(req, res);
    return;
  }

  if (url.pathname === "/api/me" && req.method === "GET") {
    const auth = requireAuth(req, res);
    if (!auth) return;
    sendJson(res, 200, { user: publicUser(auth.user) });
    return;
  }

  if (url.pathname === "/api/notifications" && req.method === "GET") {
    handleNotifications(req, res);
    return;
  }

  if (url.pathname === "/api/notifications/read" && req.method === "POST") {
    handleMarkNotificationsRead(req, res);
    return;
  }

  if (url.pathname === "/api/profile" && req.method === "PUT") {
    await handleProfileUpdate(req, res);
    return;
  }

  if (url.pathname === "/api/profile-picture" && req.method === "POST") {
    await handleProfilePicture(req, res);
    return;
  }

  if (url.pathname === "/api/posts" && req.method === "GET") {
    await handleGetPosts(req, res, url);
    return;
  }

  if (url.pathname === "/api/posts" && req.method === "POST") {
    await handleCreatePost(req, res);
    return;
  }

  if (sparkMatch && req.method === "POST") {
    await handleSpark(req, res, sparkMatch[1]);
    return;
  }

  if (baatMatch && req.method === "POST") {
    await handleBaat(req, res, baatMatch[1]);
    return;
  }

  if (postMatch && req.method === "GET") {
    handleGetPost(req, res, postMatch[1]);
    return;
  }

  if (postMatch && req.method === "DELETE") {
    handleDeletePost(req, res, postMatch[1]);
    return;
  }

  if (url.pathname === "/api/users" && req.method === "GET") {
    handleSearchUsers(req, res, url);
    return;
  }

  if (followMatch && req.method === "POST") {
    handleToggleFollow(req, res, followMatch[1]);
    return;
  }

  if (userMatch && req.method === "GET") {
    handleGetPublicUser(req, res, userMatch[1]);
    return;
  }

  sendJson(res, 404, { message: "API route not found." });
}

const server = http.createServer((req, res) => {
  if (req.url === "/healthz") {
    sendJson(res, 200, {
      status: "ok",
      app: "aangan-social",
      version: "2.3.0",
      dataDir: DATA_DIR,
      uptime: Math.round(process.uptime())
    });
    return;
  }

  if (req.url.startsWith("/api/")) {
    handleApi(req, res);
    return;
  }

  if (req.url.startsWith("/profile-pictures/")) {
    serveProfilePicture(req, res);
    return;
  }

  if (req.url.startsWith("/post-images/")) {
    servePostImage(req, res);
    return;
  }

  serveStatic(req, res);
});

server.listen(PORT, () => {
  ensureStorage();
  console.log(`Aangan running at http://localhost:${PORT}`);
});
