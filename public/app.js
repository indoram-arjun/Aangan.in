const authView = document.querySelector("#authView");
const appView = document.querySelector("#appView");
const showLogin = document.querySelector("#showLogin");
const showSignup = document.querySelector("#showSignup");
const loginForm = document.querySelector("#loginForm");
const signupForm = document.querySelector("#signupForm");
const authMessage = document.querySelector("#authMessage");
const logoutButton = document.querySelector("#logoutButton");
const notificationsButton = document.querySelector("#notificationsButton");
const mobileNotificationsButton = document.querySelector("#mobileNotificationsButton");
const notificationBadge = document.querySelector("#notificationBadge");
const mobileNotificationBadge = document.querySelector("#mobileNotificationBadge");
const notificationsOverlay = document.querySelector("#notificationsOverlay");
const notificationsList = document.querySelector("#notificationsList");
const closeNotifications = document.querySelector("#closeNotifications");
const mobileNavButtons = document.querySelectorAll("[data-nav-view]");
const mobilePanes = document.querySelectorAll("[data-mobile-view]");

const allDropsButton = document.querySelector("#allDropsButton");
const followingDropsButton = document.querySelector("#followingDropsButton");
const myDropsButton = document.querySelector("#myDropsButton");
const scopeButtons = document.querySelectorAll("[data-scope-button]");
const profileImage = document.querySelector("#profileImage");
const composerImage = document.querySelector("#composerImage");
const profileName = document.querySelector("#profileName");
const profileHandle = document.querySelector("#profileHandle");
const profileId = document.querySelector("#profileId");
const profilePictureInput = document.querySelector("#profilePictureInput");
const profileForm = document.querySelector("#profileForm");
const editName = document.querySelector("#editName");
const editHandle = document.querySelector("#editHandle");
const editLocation = document.querySelector("#editLocation");
const editBio = document.querySelector("#editBio");
const profileMessage = document.querySelector("#profileMessage");

const dropForm = document.querySelector("#dropForm");
const dropText = document.querySelector("#dropText");
const dropMood = document.querySelector("#dropMood");
const dropImageInput = document.querySelector("#dropImageInput");
const imagePreview = document.querySelector("#imagePreview");
const dropMessage = document.querySelector("#dropMessage");
const feedTitle = document.querySelector("#feedTitle");
const dropCount = document.querySelector("#dropCount");
const feedSearchInput = document.querySelector("#feedSearchInput");
const feedSearchButton = document.querySelector("#feedSearchButton");
const feedList = document.querySelector("#feedList");
const userSearchInput = document.querySelector("#userSearchInput");
const userList = document.querySelector("#userList");
const publicProfileOverlay = document.querySelector("#publicProfileOverlay");
const publicProfileContent = document.querySelector("#publicProfileContent");
const closePublicProfile = document.querySelector("#closePublicProfile");

let authToken = localStorage.getItem("aanganAuthToken") || "";
let currentUser = null;
let currentScope = "all";
let selectedDropImage = "";
let activeMobileView = "home";
let liveEvents = null;
let liveRefreshTimers = new Map();
let openPublicProfileId = "";
let openBaatPostIds = new Set();

function setMessage(element, text, isError = false) {
  element.textContent = text;
  element.classList.toggle("error", isError);
}

async function apiFetch(url, options = {}) {
  const headers = {
    ...(options.headers || {})
  };

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(url, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));
  return { response, data };
}

function showAuthMode(mode) {
  const isLogin = mode === "login";

  loginForm.classList.toggle("hidden", !isLogin);
  signupForm.classList.toggle("hidden", isLogin);
  showLogin.classList.toggle("active", isLogin);
  showSignup.classList.toggle("active", !isLogin);
  setMessage(authMessage, "");
}

function showAuthView() {
  stopRealtime();
  authView.classList.remove("hidden");
  appView.classList.add("hidden");
}

function showAppView(user) {
  currentUser = user;
  authView.classList.add("hidden");
  appView.classList.remove("hidden");
  renderProfile();
  loadFeed();
  loadUsers();
  loadNotifications();
  setMobileView("home", false);
  startRealtime();
}

function createInitialAvatar(name) {
  const initial = ((name || "A").trim().charAt(0).toUpperCase() || "A").replace(/[^A-Z0-9]/, "A");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" rx="48" fill="#1d4ed8"/><text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" font-family="Arial" font-size="42" fill="white">${initial}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function avatarFor(user) {
  if (user?.profileImageUrl) {
    return `${user.profileImageUrl}?t=${Date.now()}`;
  }

  return createInitialAvatar(user?.name || "A");
}

function renderProfile() {
  const handleText = currentUser.handle ? `@${currentUser.handle}` : currentUser.location;
  const avatar = avatarFor(currentUser);

  profileImage.src = avatar;
  composerImage.src = avatar;
  profileName.textContent = currentUser.name;
  profileHandle.textContent = handleText;
  profileId.textContent = `ID: ${currentUser.id}`;
  editName.value = currentUser.name || "";
  editHandle.value = currentUser.handle || "";
  editLocation.value = currentUser.location || "";
  editBio.value = currentUser.bio || "";
}

function saveAuth(token, user) {
  authToken = token;
  localStorage.setItem("aanganAuthToken", token);
  showAppView(user);
}

async function checkLogin() {
  if (!authToken) {
    showAuthView();
    return;
  }

  const { response, data } = await apiFetch("/api/me");

  if (!response.ok) {
    authToken = "";
    localStorage.removeItem("aanganAuthToken");
    showAuthView();
    return;
  }

  showAppView(data.user);
}

function createUserMeta(user) {
  const meta = [];
  if (user.handle) meta.push(`@${user.handle}`);
  if (user.location) meta.push(user.location);
  return meta.join(" - ");
}

function createAuthorBlock(user) {
  const author = document.createElement("div");
  author.className = "author-block";
  if (user.id) {
    author.dataset.userId = user.id;
    author.tabIndex = 0;
    author.role = "button";
  }

  const image = document.createElement("img");
  image.className = "mini-avatar";
  image.alt = `${user.name} profile picture`;
  image.src = avatarFor(user);

  const text = document.createElement("div");

  const name = document.createElement("strong");
  name.textContent = user.name;

  const meta = document.createElement("span");
  meta.textContent = createUserMeta(user);

  text.append(name, meta);
  author.append(image, text);
  return author;
}

function getSparkContent(post) {
  return `<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.2 2.8c.4 3.2-.9 5.1-2.5 6.9-1.3 1.5-2.6 3-2.3 5.2.3 2.4 2.3 4.3 4.7 4.3 2.8 0 5-2.2 5-5 0-2.8-1.8-5.2-4.9-7.8Z"></path><path d="M9.7 13.8c-.8 1.7-.1 4.1 2.3 4.1 1.5 0 2.6-1.1 2.6-2.6 0-1.2-.6-2.2-1.7-3.3-.2 1.3-.8 2.1-1.6 2.8"></path></svg><span>${post.sparkCount} Spark</span>`;
}

function getBaatContent(post) {
  return `<svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6.5A3.5 3.5 0 0 1 8 3h8a3.5 3.5 0 0 1 3.5 3.5v5A3.5 3.5 0 0 1 16 15h-4.5L6 20v-5A3.5 3.5 0 0 1 4.5 11.5v-5Z"></path></svg><span>${post.baatCount} Baat</span>`;
}

function startRealtime() {
  stopRealtime();

  if (!authToken || !window.EventSource) {
    return;
  }

  liveEvents = new EventSource(`/api/events?token=${encodeURIComponent(authToken)}`);
  liveEvents.addEventListener("feed-updated", handleLiveEvent);
  liveEvents.addEventListener("profile-updated", handleLiveEvent);
  liveEvents.addEventListener("notification-updated", handleLiveEvent);
  liveEvents.onerror = () => {
    if (liveEvents?.readyState === EventSource.CLOSED) {
      stopRealtime();
    }
  };
}

function stopRealtime() {
  if (liveEvents) {
    liveEvents.close();
    liveEvents = null;
  }

  liveRefreshTimers.forEach((timer) => clearTimeout(timer));
  liveRefreshTimers.clear();
}

function queueLiveTask(key, task, delay = 180) {
  if (liveRefreshTimers.has(key)) {
    clearTimeout(liveRefreshTimers.get(key));
  }

  const timer = setTimeout(async () => {
    liveRefreshTimers.delete(key);
    await task();
  }, delay);

  liveRefreshTimers.set(key, timer);
}

function handleLiveEvent(event) {
  const payload = JSON.parse(event.data || "{}");

  if (payload.type === "feed-updated") {
    queueLiveTask(`post-${payload.postId || "feed"}`, () => handlePostLiveUpdate(payload));
    return;
  }

  if (payload.type === "profile-updated") {
    queueLiveTask(`profile-${payload.userId || "all"}`, () => handleProfileLiveUpdate(payload));
    return;
  }

  if (payload.type === "notification-updated" && payload.userId === currentUser?.id) {
    queueLiveTask("notifications", loadNotifications);
  }
}

async function handlePostLiveUpdate(payload) {
  if (!authToken) return;

  if (payload.reason === "drop-deleted") {
    removePostFromFeed(payload.postId);
    return;
  }

  if (!payload.postId) return;

  const post = await fetchSinglePost(payload.postId);
  if (!post) return;

  if (payload.reason === "drop-created") {
    addPostToFeed(post);
    return;
  }

  if (payload.reason === "spark-updated") {
    updateSparkInFeed(post);
    if (openPublicProfileId && post.author?.id === openPublicProfileId) {
      openPublicProfile(openPublicProfileId, true);
    }
    return;
  }

  updatePostInFeed(post);

  if (openPublicProfileId && post.author?.id === openPublicProfileId) {
    openPublicProfile(openPublicProfileId, true);
  }
}

async function handleProfileLiveUpdate(payload) {
  if (!payload.userId) return;

  if (payload.userId === currentUser?.id) {
    const { response, data } = await apiFetch("/api/me");
    if (response.ok) {
      currentUser = data.user;
      renderProfile();
    }
  }

  const { response, data } = await apiFetch(`/api/users/${encodeURIComponent(payload.userId)}`);
  if (!response.ok) return;

  updateVisibleAuthor(data.user);

  if (openPublicProfileId === payload.userId) {
    renderPublicProfile(data);
  }
}

function createPostCard(post) {
  const card = document.createElement("article");
  card.className = "drop-card";
  card.dataset.postId = post.id;

  const header = document.createElement("div");
  header.className = "drop-header";
  header.append(createAuthorBlock(post.author));

  const headerRight = document.createElement("div");
  headerRight.className = "drop-meta";

  const mood = document.createElement("span");
  mood.className = "mood-pill";
  mood.textContent = post.mood;

  const time = document.createElement("span");
  time.textContent = post.formattedCreatedAt;

  headerRight.append(mood, time);
  header.append(headerRight);
  card.append(header);

  if (post.text) {
    const content = document.createElement("p");
    content.className = "drop-text";
    content.textContent = post.text;
    card.append(content);
  }

  if (post.imageUrl) {
    const image = document.createElement("img");
    image.className = "drop-image";
    image.alt = "Drop image";
    image.src = `${post.imageUrl}?t=${Date.now()}`;
    card.append(image);
  }

  const actions = document.createElement("div");
  actions.className = "drop-actions";

  const sparkButton = document.createElement("button");
  sparkButton.className = `action-button${post.sparkedByMe ? " active" : ""}`;
  sparkButton.type = "button";
  sparkButton.dataset.sparkId = post.id;
  sparkButton.innerHTML = getSparkContent(post);

  const baatButton = document.createElement("button");
  baatButton.className = `action-button baat-toggle${openBaatPostIds.has(post.id) ? " active" : ""}`;
  baatButton.type = "button";
  baatButton.dataset.toggleBaatId = post.id;
  baatButton.innerHTML = getBaatContent(post);

  actions.append(sparkButton, baatButton);

  if (post.canDelete) {
    const deleteButton = document.createElement("button");
    deleteButton.className = "text-button danger";
    deleteButton.type = "button";
    deleteButton.dataset.deleteId = post.id;
    deleteButton.textContent = "Remove";
    actions.append(deleteButton);
  }

  card.append(actions);

  const baatSection = document.createElement("div");
  baatSection.className = `baat-section${openBaatPostIds.has(post.id) ? "" : " hidden"}`;
  baatSection.dataset.baatSectionId = post.id;

  const baatList = document.createElement("div");
  baatList.className = "baat-list";
  post.baats.slice(-3).forEach((baat) => {
    const item = document.createElement("div");
    item.className = "baat-item";

    const author = document.createElement("strong");
    author.textContent = baat.author.name;

    const text = document.createElement("span");
    text.textContent = baat.text;

    item.append(author, text);
    baatList.append(item);
  });
  baatSection.append(baatList);

  const baatForm = document.createElement("form");
  baatForm.className = "baat-form";
  baatForm.dataset.baatId = post.id;

  const input = document.createElement("input");
  input.name = "text";
  input.type = "text";
  input.maxLength = 240;
  input.placeholder = "Add a Baat";

  const button = document.createElement("button");
  button.type = "submit";
  button.textContent = "Send";

  baatForm.append(input, button);
  baatSection.append(baatForm);
  card.append(baatSection);
  return card;
}

function renderFeed(posts) {
  feedList.innerHTML = "";
  dropCount.textContent = posts.length;
  feedTitle.textContent = currentScope === "mine"
    ? "Mera Kona Drops"
    : currentScope === "following"
      ? "Following Drops"
      : "Aangan Drops";

  if (posts.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = currentScope === "mine"
      ? "Aapka pehla Drop yahan dikhega."
      : currentScope === "following"
        ? "Jinko follow karoge, unke Drops yahan dikhenge."
        : "Aangan abhi shaant hai.";
    feedList.append(empty);
    return;
  }

  posts.forEach((post) => feedList.append(createPostCard(post)));
}

function getPostCard(postId) {
  return feedList.querySelector(`[data-post-id="${CSS.escape(postId)}"]`);
}

function updatePostInFeed(post) {
  const existingCard = getPostCard(post.id);

  if (!existingCard) {
    return false;
  }

  existingCard.replaceWith(createPostCard(post));
  return true;
}

function updateSparkInFeed(post) {
  const existingCard = getPostCard(post.id);

  if (!existingCard) {
    return false;
  }

  const sparkButton = existingCard.querySelector("[data-spark-id]");
  if (!sparkButton) {
    return false;
  }

  sparkButton.classList.toggle("active", post.sparkedByMe);
  sparkButton.innerHTML = getSparkContent(post);
  return true;
}

function toggleBaatSection(postId) {
  const section = feedList.querySelector(`[data-baat-section-id="${CSS.escape(postId)}"]`);
  const toggle = feedList.querySelector(`[data-toggle-baat-id="${CSS.escape(postId)}"]`);

  if (!section || !toggle) return;

  const shouldOpen = section.classList.contains("hidden");
  section.classList.toggle("hidden", !shouldOpen);
  toggle.classList.toggle("active", shouldOpen);

  if (shouldOpen) {
    openBaatPostIds.add(postId);
    const input = section.querySelector("input");
    if (input) input.focus();
  } else {
    openBaatPostIds.delete(postId);
  }
}

function addPostToFeed(post) {
  if (currentScope === "mine" && post.author.id !== currentUser.id) {
    return;
  }

  if (
    currentScope === "following" &&
    post.author.id !== currentUser.id &&
    !currentUser.followingIds?.includes(post.author.id)
  ) {
    return;
  }

  if (feedSearchInput.value.trim()) {
    return;
  }

  if (getPostCard(post.id)) {
    updatePostInFeed(post);
    return;
  }

  const empty = feedList.querySelector(".empty-state");
  if (empty) empty.remove();

  feedList.prepend(createPostCard(post));
  dropCount.textContent = Number(dropCount.textContent || 0) + 1;
}

function removePostFromFeed(postId) {
  const existingCard = getPostCard(postId);

  if (!existingCard) {
    return;
  }

  existingCard.remove();
  dropCount.textContent = Math.max(0, Number(dropCount.textContent || 0) - 1);

  if (!feedList.children.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = currentScope === "mine"
      ? "Aapka pehla Drop yahan dikhega."
      : currentScope === "following"
        ? "Jinko follow karoge, unke Drops yahan dikhenge."
        : "Aangan abhi shaant hai.";
    feedList.append(empty);
  }
}

async function fetchSinglePost(postId) {
  const { response, data } = await apiFetch(`/api/posts/${encodeURIComponent(postId)}`);

  if (!response.ok) {
    return null;
  }

  return data;
}

function updateVisibleAuthor(user) {
  document.querySelectorAll(`[data-user-id="${CSS.escape(user.id)}"]`).forEach((block) => {
    const image = block.querySelector("img");
    const name = block.querySelector("strong");
    const meta = block.querySelector("span");

    if (image) image.src = avatarFor(user);
    if (name) name.textContent = user.name;
    if (meta) meta.textContent = createUserMeta(user);
  });
}

async function loadFeed() {
  if (!authToken) return;

  const search = feedSearchInput.value.trim();
  const url = `/api/posts?scope=${encodeURIComponent(currentScope)}&search=${encodeURIComponent(search)}`;
  const { response, data } = await apiFetch(url);

  if (response.status === 401) {
    localStorage.removeItem("aanganAuthToken");
    showAuthView();
    return;
  }

  renderFeed(Array.isArray(data) ? data : []);
}

function renderUsers(users) {
  userList.innerHTML = "";

  if (users.length === 0) {
    const empty = document.createElement("div");
    empty.className = "mini-empty";
    empty.textContent = "No people found.";
    userList.append(empty);
    return;
  }

  users.forEach((user) => {
    const item = document.createElement("div");
    item.className = "user-row";
    item.append(createAuthorBlock(user));

    if (user.bio) {
      const bio = document.createElement("p");
      bio.textContent = user.bio;
      item.append(bio);
    }

    userList.append(item);
  });
}

function createProfileDropPreview(post) {
  const card = document.createElement("article");
  card.className = "profile-drop-preview";

  const meta = document.createElement("div");
  meta.className = "profile-drop-meta";

  const mood = document.createElement("span");
  mood.className = "mood-pill";
  mood.textContent = post.mood;

  const time = document.createElement("span");
  time.textContent = post.formattedCreatedAt;

  meta.append(mood, time);
  card.append(meta);

  if (post.text) {
    const text = document.createElement("p");
    text.textContent = post.text;
    card.append(text);
  }

  if (post.imageUrl) {
    const image = document.createElement("img");
    image.alt = "Drop image";
    image.src = `${post.imageUrl}?t=${Date.now()}`;
    card.append(image);
  }

  const stats = document.createElement("div");
  stats.className = "profile-drop-stats";
  stats.textContent = `${post.sparkCount} Spark - ${post.baatCount} Baat`;
  card.append(stats);

  return card;
}

function renderPublicProfile(data) {
  const { user, stats, posts, isMe, isFollowing } = data;
  publicProfileContent.innerHTML = "";

  const header = document.createElement("div");
  header.className = "public-profile-head";

  const image = document.createElement("img");
  image.className = "profile-image";
  image.alt = `${user.name} profile picture`;
  image.src = avatarFor(user);

  const text = document.createElement("div");
  const name = document.createElement("h2");
  name.textContent = user.name;

  const handle = document.createElement("p");
  handle.className = "muted";
  handle.textContent = createUserMeta(user) || "Aangan member";

  const bio = document.createElement("p");
  bio.className = "public-profile-bio";
  bio.textContent = user.bio || "No bio yet.";

  text.append(name, handle, bio);
  if (!isMe) {
    const followButton = document.createElement("button");
    followButton.className = `follow-button${isFollowing ? " following" : ""}`;
    followButton.type = "button";
    followButton.dataset.followId = user.id;
    followButton.textContent = isFollowing ? "Following" : "Follow";
    text.append(followButton);
  }
  header.append(image, text);

  const statRow = document.createElement("div");
  statRow.className = "public-profile-stats";
  [
    ["Drops", stats.drops],
    ["Followers", stats.followers],
    ["Following", stats.following],
    ["Spark", stats.sparks],
    ["Baat", stats.baats]
  ].forEach(([label, value]) => {
    const stat = document.createElement("div");
    const number = document.createElement("strong");
    number.textContent = value;
    const caption = document.createElement("span");
    caption.textContent = label;
    stat.append(number, caption);
    statRow.append(stat);
  });

  const dropsTitle = document.createElement("h3");
  dropsTitle.textContent = "Recent Drops";

  const dropList = document.createElement("div");
  dropList.className = "profile-drop-list";

  if (posts.length === 0) {
    const empty = document.createElement("div");
    empty.className = "mini-empty";
    empty.textContent = "Abhi koi Drop nahi hai.";
    dropList.append(empty);
  } else {
    posts.slice(0, 8).forEach((post) => dropList.append(createProfileDropPreview(post)));
  }

  publicProfileContent.append(header, statRow, dropsTitle, dropList);
}

async function openPublicProfile(userId, silent = false) {
  if (!userId) return;

  if (!silent) {
    publicProfileContent.innerHTML = `<div class="mini-empty">Profile load ho raha hai...</div>`;
    publicProfileOverlay.classList.remove("hidden");
  }

  const { response, data } = await apiFetch(`/api/users/${encodeURIComponent(userId)}`);

  if (!response.ok) {
    publicProfileContent.innerHTML = `<div class="mini-empty">${data.message || "Profile open nahi hua."}</div>`;
    publicProfileOverlay.classList.remove("hidden");
    return;
  }

  openPublicProfileId = userId;
  renderPublicProfile(data);
  publicProfileOverlay.classList.remove("hidden");
}

function closeProfileOverlay() {
  openPublicProfileId = "";
  publicProfileOverlay.classList.add("hidden");
}

function renderNotifications(data) {
  const notifications = data.notifications || [];
  const unreadCount = data.unreadCount || 0;

  notificationBadge.textContent = unreadCount > 9 ? "9+" : String(unreadCount);
  notificationBadge.classList.toggle("hidden", unreadCount === 0);
  mobileNotificationBadge.textContent = notificationBadge.textContent;
  mobileNotificationBadge.classList.toggle("hidden", unreadCount === 0);
  notificationsList.innerHTML = "";

  if (notifications.length === 0) {
    const empty = document.createElement("div");
    empty.className = "mini-empty";
    empty.textContent = "Abhi koi notification nahi hai.";
    notificationsList.append(empty);
    return;
  }

  notifications.forEach((notification) => {
    const item = document.createElement("article");
    item.className = `notification-item${notification.read ? "" : " unread"}`;
    item.dataset.userId = notification.from.id;

    const author = createAuthorBlock(notification.from);
    const message = document.createElement("p");
    message.textContent = notification.message;

    const time = document.createElement("span");
    time.className = "tiny";
    time.textContent = notification.formattedCreatedAt;

    item.append(author, message, time);
    if (notification.postId) {
      item.dataset.postId = notification.postId;
    }

    notificationsList.append(item);
  });
}

async function focusPost(postId) {
  const post = await fetchSinglePost(postId);
  if (!post) return;

  currentScope = "all";
  scopeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.scopeButton === "all");
  });
  feedSearchInput.value = "";
  setMobileView("home", false);

  if (!updatePostInFeed(post)) {
    addPostToFeed(post);
  }

  const card = getPostCard(post.id);
  if (!card) return;

  card.classList.add("attention");
  card.scrollIntoView({ behavior: "smooth", block: "center" });
  setTimeout(() => card.classList.remove("attention"), 1600);
}

async function loadNotifications() {
  if (!authToken) return;

  const { response, data } = await apiFetch("/api/notifications");
  if (!response.ok) return;

  renderNotifications(data);
}

async function openNotifications() {
  await loadNotifications();
  notificationsOverlay.classList.remove("hidden");
  mobileNavButtons.forEach((button) => button.classList.remove("active"));
  mobileNotificationsButton.classList.add("active");
  await apiFetch("/api/notifications/read", { method: "POST" });
  await loadNotifications();
}

async function loadUsers() {
  if (!authToken) return;

  const search = userSearchInput.value.trim();
  const { response, data } = await apiFetch(`/api/users?search=${encodeURIComponent(search)}`);

  if (!response.ok) {
    renderUsers([]);
    return;
  }

  renderUsers(Array.isArray(data) ? data : []);
}

function setScope(scope) {
  currentScope = scope;
  scopeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.scopeButton === scope);
  });
  setMobileView("home", false);
  loadFeed();
}

function setMobileView(view, shouldLoad = true) {
  activeMobileView = view;
  mobileNotificationsButton.classList.remove("active");

  mobileNavButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.navView === view);
  });

  mobilePanes.forEach((pane) => {
    pane.classList.toggle("mobile-active", pane.dataset.mobileView === view);
  });

  if (shouldLoad && view === "home") {
    loadFeed();
  }

  if (shouldLoad && view === "discover") {
    loadUsers();
  }

  if (view === "profile" && currentUser) {
    renderProfile();
  }

  if (window.matchMedia("(max-width: 760px)").matches) {
    window.scrollTo({ top: 0, behavior: "auto" });
  }
}

function clearDropImage() {
  selectedDropImage = "";
  dropImageInput.value = "";
  imagePreview.innerHTML = "";
  imagePreview.classList.add("hidden");
}

showLogin.addEventListener("click", () => showAuthMode("login"));
showSignup.addEventListener("click", () => showAuthMode("signup"));
scopeButtons.forEach((button) => {
  button.addEventListener("click", () => setScope(button.dataset.scopeButton));
});
mobileNavButtons.forEach((button) => {
  button.addEventListener("click", () => setMobileView(button.dataset.navView));
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage(authMessage, "Login ho raha hai...");

  const { response, data } = await apiFetch("/api/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email: loginForm.email.value,
      password: loginForm.password.value
    })
  });

  if (!response.ok) {
    setMessage(authMessage, data.message || "Login failed.", true);
    return;
  }

  loginForm.reset();
  saveAuth(data.token, data.user);
});

signupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage(authMessage, "Kona ban raha hai...");

  const { response, data } = await apiFetch("/api/signup", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: signupForm.name.value,
      email: signupForm.email.value,
      password: signupForm.password.value,
      location: signupForm.location.value,
      mobile: signupForm.mobile.value,
      privacyConsent: signupForm.privacyConsent.checked,
      currentLink: window.location.href
    })
  });

  if (!response.ok) {
    setMessage(authMessage, data.message || "Signup failed.", true);
    return;
  }

  signupForm.reset();
  saveAuth(data.token, data.user);
});

logoutButton.addEventListener("click", async () => {
  await apiFetch("/api/logout", { method: "POST" });

  stopRealtime();
  authToken = "";
  currentUser = null;
  localStorage.removeItem("aanganAuthToken");
  showAuthView();
});

profilePictureInput.addEventListener("change", () => {
  const file = profilePictureInput.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.addEventListener("load", async () => {
    const { response, data } = await apiFetch("/api/profile-picture", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        imageData: reader.result
      })
    });

    if (!response.ok) {
      setMessage(profileMessage, data.message || "DP upload failed.", true);
      return;
    }

  currentUser = data.user;
  renderProfile();
  updateVisibleAuthor(currentUser);
  setMessage(profileMessage, "DP updated.");
  });

  reader.readAsDataURL(file);
});

profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage(profileMessage, "Saving...");

  const { response, data } = await apiFetch("/api/profile", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: editName.value,
      handle: editHandle.value,
      location: editLocation.value,
      bio: editBio.value
    })
  });

  if (!response.ok) {
    setMessage(profileMessage, data.message || "Profile save nahi hua.", true);
    return;
  }

  currentUser = data.user;
  renderProfile();
  updateVisibleAuthor(currentUser);
  loadUsers();
  setMessage(profileMessage, "Kona saved.");
});

dropImageInput.addEventListener("change", () => {
  const file = dropImageInput.files[0];
  if (!file) {
    clearDropImage();
    return;
  }

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    selectedDropImage = reader.result;
    imagePreview.innerHTML = "";

    const image = document.createElement("img");
    image.alt = "Selected Drop image";
    image.src = selectedDropImage;

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "text-button";
    removeButton.textContent = "Remove image";
    removeButton.addEventListener("click", clearDropImage);

    imagePreview.append(image, removeButton);
    imagePreview.classList.remove("hidden");
  });

  reader.readAsDataURL(file);
});

dropForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage(dropMessage, "Drop save ho raha hai...");

  const { response, data } = await apiFetch("/api/posts", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      text: dropText.value,
      mood: dropMood.value,
      imageData: selectedDropImage
    })
  });

  if (!response.ok) {
    setMessage(dropMessage, data.message || "Drop save nahi hua.", true);
    return;
  }

  dropForm.reset();
  clearDropImage();
  setMessage(dropMessage, "Drop live ho gaya.");
  currentScope = "all";
  scopeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.scopeButton === "all");
  });
  feedSearchInput.value = "";
  setMobileView("home", false);
  addPostToFeed(data);
});

feedList.addEventListener("click", async (event) => {
  const userTrigger = event.target.closest("[data-user-id]");
  if (userTrigger && feedList.contains(userTrigger)) {
    openPublicProfile(userTrigger.dataset.userId);
    return;
  }

  const baatToggle = event.target.closest("[data-toggle-baat-id]");
  if (baatToggle) {
    toggleBaatSection(baatToggle.dataset.toggleBaatId);
    return;
  }

  const sparkButton = event.target.closest("[data-spark-id]");
  const deleteButton = event.target.closest("[data-delete-id]");
  const sparkId = sparkButton?.dataset.sparkId;
  const deleteId = deleteButton?.dataset.deleteId;

  if (sparkId) {
    const { response, data } = await apiFetch(`/api/posts/${encodeURIComponent(sparkId)}/spark`, {
      method: "POST"
    });

    if (response.ok) {
      updateSparkInFeed(data);
    }
  }

  if (deleteId) {
    const { response } = await apiFetch(`/api/posts/${encodeURIComponent(deleteId)}`, {
      method: "DELETE"
    });

    if (response.ok) {
      removePostFromFeed(deleteId);
    }
  }
});

userList.addEventListener("click", (event) => {
  const userTrigger = event.target.closest("[data-user-id]");
  if (userTrigger && userList.contains(userTrigger)) {
    openPublicProfile(userTrigger.dataset.userId);
  }
});

userList.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;

  const userTrigger = event.target.closest("[data-user-id]");
  if (userTrigger && userList.contains(userTrigger)) {
    event.preventDefault();
    openPublicProfile(userTrigger.dataset.userId);
  }
});

feedList.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;

  const userTrigger = event.target.closest("[data-user-id]");
  if (userTrigger && feedList.contains(userTrigger)) {
    event.preventDefault();
    openPublicProfile(userTrigger.dataset.userId);
  }
});

closePublicProfile.addEventListener("click", closeProfileOverlay);

publicProfileOverlay.addEventListener("click", (event) => {
  const followButton = event.target.closest("[data-follow-id]");
  if (followButton) {
    event.preventDefault();
    toggleFollow(followButton.dataset.followId);
    return;
  }

  if (event.target === publicProfileOverlay) {
    closeProfileOverlay();
  }
});

notificationsButton.addEventListener("click", openNotifications);
mobileNotificationsButton.addEventListener("click", openNotifications);
closeNotifications.addEventListener("click", () => notificationsOverlay.classList.add("hidden"));

notificationsOverlay.addEventListener("click", (event) => {
  const notificationItem = event.target.closest("[data-post-id]");

  if (notificationItem) {
    notificationsOverlay.classList.add("hidden");
    focusPost(notificationItem.dataset.postId);
    return;
  }

  const userItem = event.target.closest("[data-user-id]");
  if (userItem && notificationsOverlay.contains(userItem)) {
    notificationsOverlay.classList.add("hidden");
    openPublicProfile(userItem.dataset.userId);
    return;
  }

  if (event.target === notificationsOverlay) {
    notificationsOverlay.classList.add("hidden");
  }
});

async function toggleFollow(userId) {
  const { response, data } = await apiFetch(`/api/users/${encodeURIComponent(userId)}/follow`, {
    method: "POST"
  });

  if (!response.ok) return;

  if (data.viewer) {
    currentUser = data.viewer;
    renderProfile();
  }

  await openPublicProfile(userId, true);
  loadUsers();
}

feedList.addEventListener("submit", async (event) => {
  if (!event.target.classList.contains("baat-form")) return;

  event.preventDefault();
  const form = event.target;
  const postId = form.dataset.baatId;
  const input = form.elements.text;

  const { response, data } = await apiFetch(`/api/posts/${encodeURIComponent(postId)}/baat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      text: input.value
    })
  });

  if (response.ok) {
    input.value = "";
    openBaatPostIds.add(postId);
    updatePostInFeed(data);
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js").catch(() => {});
  });
}

feedSearchButton.addEventListener("click", loadFeed);
feedSearchInput.addEventListener("input", loadFeed);
userSearchInput.addEventListener("input", loadUsers);

checkLogin();
