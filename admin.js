// ===== SETTINGS =====
// Wohi Web App URL yahan paste karein jo app.js mein lagaya tha.
const API_URL = 'https://script.google.com/macros/s/AKfycbyM6H5K0GKQA6oAaOqf6-CHfeC531dI_a0EGGxB6sAF6Nw7tdFJBZusltRAeo0SIvewFQ/exec';
const STATUSES = ['Pending', 'Confirmed', 'Cancelled'];

// ===== PAGE ELEMENTS =====
const adminMessage = document.getElementById('adminMessage');
const tableWrap = document.getElementById('tableWrap');
const bookingsBody = document.getElementById('bookingsBody');
const refreshBtn = document.getElementById('refreshBtn');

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

// ===== LOAD BOOKINGS FROM THE BACKEND =====
async function loadBookings(keepMessage) {
  if (!isConfigured()) {
    tableWrap.classList.add('hidden');
    showMessage('error', 'The dashboard is not connected yet. Please set the backend URL in admin.js.');
    return;
  }

  if (!keepMessage) {
    showMessage('info', 'Loading bookings...');
    tableWrap.classList.add('hidden');
  }
  refreshBtn.disabled = true;

  try {
    // t=... se browser purana (cached) jawab nahi deta
    const response = await fetch(API_URL + '?action=bookings&t=' + Date.now());
    const data = await response.json();

    if (!data.success) {
      throw new Error(data.message || 'Could not load bookings.');
    }

    updateSummary(data.bookings);

    if (data.bookings.length === 0) {
      tableWrap.classList.add('hidden');
      showMessage('info', 'No bookings yet. New bookings will appear here.');
    } else {
      renderTable(data.bookings);
      tableWrap.classList.remove('hidden');
      if (!keepMessage) hideMessage();
    }
  } catch (err) {
    tableWrap.classList.add('hidden');
    showMessage('error', 'Could not load bookings. Please check your internet connection and try again.');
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
        status: newStatus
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

loadBookings(false);