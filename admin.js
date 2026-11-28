// ===== SETTINGS =====
// Wohi Web App URL yahan paste karein jo app.js mein lagaya tha.
const API_URL = 'https://script.google.com/macros/s/AKfycbyM6H5K0GKQA6oAaOqf6-CHfeC531dI_a0EGGxB6sAF6Nw7tdFJBZusltRAeo0SIvewFQ/exec';
const STATUSES = ['Pending', 'Confirmed', 'Cancelled'];
let adminPin = sessionStorage.getItem('adminPin') || '';

// ===== PAGE ELEMENTS =====
const adminMessage = document.getElementById('adminMessage');
const tableWrap = document.getElementById('tableWrap');
const bookingsBody = document.getElementById('bookingsBody');
const refreshBtn = document.getElementById('refreshBtn');
const filtersBar = document.getElementById('filtersBar');
const searchInput = document.getElementById('searchInput');
const statusFilter = document.getElementById('statusFilter');
const dateFilter = document.getElementById('dateFilter');
const clearFiltersBtn = document.getElementById('clearFiltersBtn');
const resultCount = document.getElementById('resultCount');
const noResults = document.getElementById('noResults');
const loginCard = document.getElementById('loginCard');
const loginForm = document.getElementById('loginForm');
const pinInput = document.getElementById('pinInput');
const loginError = document.getElementById('loginError');
const loginBtn = document.getElementById('loginBtn');
const logoutBtn = document.getElementById('logoutBtn');
const dashboard = document.getElementById('dashboard');

let allBookings = []; // server se aayi hui poori list

// ===== HELPERS =====
function isConfigured() {
  return API_URL && API_URL.indexOf('PASTE_') !== 0;
}

function showMessage(type, text) {
  adminMessage.className = 'alert alert-' + type;
  adminMessage.textContent = text;
}

function hideMessage() {
  adminMessage.className = 'alert hidden';
  adminMessage.textContent = '';
}

function formatDateTime(dateString, timeString) {
  const parts = dateString.split('-');
  if (parts.length !== 3) return dateString + ' ' + timeString;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  const nice = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return nice + ', ' + timeString;
}

function updateSummary(bookings) {
  const count = function (status) {
    return bookings.filter(function (b) { return b.status === status; }).length;
  };
  document.getElementById('statTotal').textContent = bookings.length;
  document.getElementById('statPending').textContent = count('Pending');
  document.getElementById('statConfirmed').textContent = count('Confirmed');
  document.getElementById('statCancelled').textContent = count('Cancelled');
}

function applyStatusColor(select) {
  select.classList.remove('status-pending', 'status-confirmed', 'status-cancelled');
  select.classList.add('status-' + select.value.toLowerCase());
}

// ===== TABLE =====
function makeCell(text) {
  const td = document.createElement('td');
  td.textContent = text; // textContent use karne se customer ka text code ki tarah nahi chalta
  return td;
}

function renderTable(bookings) {
  bookingsBody.innerHTML = '';

  bookings.forEach(function (b) {
    const tr = document.createElement('tr');
    tr.appendChild(makeCell(b.bookingId));
    tr.appendChild(makeCell(b.name));
    tr.appendChild(makeCell(b.phone));
    tr.appendChild(makeCell(b.email));
    tr.appendChild(makeCell(b.service));
    tr.appendChild(makeCell(formatDateTime(b.date, b.time)));

    const statusCell = document.createElement('td');
    const select = document.createElement('select');
    select.className = 'status-select';
    select.setAttribute('aria-label', 'Status for booking ' + b.bookingId);

    STATUSES.forEach(function (s) {
      const option = document.createElement('option');
      option.value = s;
      option.textContent = s;
      select.appendChild(option);
    });

    select.value = b.status;
    select.dataset.current = b.status;
    applyStatusColor(select);

    select.addEventListener('change', function () {
      updateStatus(b.bookingId, select);
    });

    statusCell.appendChild(select);
    tr.appendChild(statusCell);
    bookingsBody.appendChild(tr);
  });
}

// ===== LOGIN / DASHBOARD VIEW =====
function showLogin(errorText) {
  dashboard.classList.add('hidden');
  loginCard.classList.remove('hidden');
  loginError.textContent = errorText || '';
  pinInput.value = '';
  pinInput.focus();
}

function showDashboard() {
  loginCard.classList.add('hidden');
  dashboard.classList.remove('hidden');
}

// ===== SEARCH & FILTERS =====
function getFilteredBookings() {
  const query = searchInput.value.trim().toLowerCase();
  const status = statusFilter.value;
  const date = dateFilter.value;

  return allBookings.filter(function (b) {
    if (status && b.status !== status) return false;
    if (date && b.date !== date) return false;
    if (query) {
      const text = [b.bookingId, b.name, b.phone, b.email, b.service].join(' ').toLowerCase() +
        ' ' + String(b.phone).replace(/\D/g, '');
      if (text.indexOf(query) === -1) return false;
    }
    return true;
  });
}

function hideListArea() {
  tableWrap.classList.add('hidden');
  filtersBar.classList.add('hidden');
  resultCount.classList.add('hidden');
  noResults.classList.add('hidden');
}

// Filters ke mutabiq table dikhata hai (summary cards hamesha poore data ke rehte hain)
function renderView() {
  const filtered = getFilteredBookings();
  resultCount.textContent = 'Showing ' + filtered.length + ' of ' + allBookings.length + ' bookings';
  resultCount.classList.remove('hidden');

  if (filtered.length === 0) {
    tableWrap.classList.add('hidden');
    noResults.classList.remove('hidden');
  } else {
    noResults.classList.add('hidden');
    renderTable(filtered);
    tableWrap.classList.remove('hidden');
  }
}

// ===== LOAD BOOKINGS FROM THE BACKEND =====
async function loadBookings(keepMessage) {
  if (!isConfigured()) {
    showDashboard();
    hideListArea();
    showMessage('error', 'The dashboard is not connected yet. Please set the backend URL in admin.js.');
    return;
  }

  if (!adminPin) {
    showLogin('');
    return;
  }

  showDashboard();

  if (!keepMessage) {
    showMessage('info', 'Loading bookings...');
    hideListArea();
  }
  refreshBtn.disabled = true;

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'bookings', pin: adminPin })
    });
    const data = await response.json();

    if (!data.success) {
      if (data.code === 'UNAUTHORIZED') {
        adminPin = '';
        sessionStorage.removeItem('adminPin');
        hideListArea();
        showLogin('Incorrect PIN. Please try again.');
        return;
      }
      throw new Error(data.message || 'Could not load bookings.');
    }

    sessionStorage.setItem('adminPin', adminPin);
    allBookings = data.bookings;
    updateSummary(allBookings);

    if (allBookings.length === 0) {
      hideListArea();
      showMessage('info', 'No bookings yet. New bookings will appear here.');
    } else {
      filtersBar.classList.remove('hidden');
      renderView();
      if (!keepMessage) hideMessage();
    }
  } catch (err) {
    hideListArea();
    showMessage('error', 'Could not load bookings (' + (err && err.message ? err.message : 'unknown error') + '). Please check your internet connection and try again.');
  } finally {
    refreshBtn.disabled = false;
  }
}

// ===== UPDATE STATUS =====
async function updateStatus(bookingId, select) {
  const newStatus = select.value;
  const previousStatus = select.dataset.current;

  select.disabled = true;
  showMessage('info', 'Updating status...');

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'updateStatus',
        bookingId: bookingId,
        status: newStatus,
        pin: adminPin
      })
    });
    const result = await response.json();

    if (result && result.success) {
      showMessage('success', 'Status for ' + bookingId + ' updated to ' + newStatus + '.');
      await loadBookings(true); // table dobara asli data se bharo
    } else {
      select.value = previousStatus;
      applyStatusColor(select);
      select.disabled = false;
      showMessage('error', (result && result.message) ? result.message : 'The status could not be updated.');
    }
  } catch (err) {
    select.value = previousStatus;
    applyStatusColor(select);
    select.disabled = false;
    showMessage('error', 'Could not reach the server. The status was not updated.');
  }
}

refreshBtn.addEventListener('click', function () {
  loadBookings(false);
});

loginForm.addEventListener('submit', function (event) {
  event.preventDefault();
  const pin = pinInput.value.trim();
  if (!pin) {
    loginError.textContent = 'Please enter your PIN.';
    return;
  }
  adminPin = pin;
  loginError.textContent = '';
  loginBtn.disabled = true;
  loadBookings(false).then(function () {
    loginBtn.disabled = false;
  });
});

logoutBtn.addEventListener('click', function () {
  adminPin = '';
  allBookings = [];
  sessionStorage.removeItem('adminPin');
  showLogin('');
});

searchInput.addEventListener('input', renderView);
statusFilter.addEventListener('change', renderView);
dateFilter.addEventListener('change', renderView);
clearFiltersBtn.addEventListener('click', function () {
  searchInput.value = '';
  statusFilter.value = '';
  dateFilter.value = '';
  renderView();
});

loadBookings(false);