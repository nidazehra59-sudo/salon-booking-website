// ===== SETTINGS =====
// Wohi Web App URL jo app.js aur admin.js mein hai.
const API_URL = 'https://script.google.com/macros/s/AKfycbyM6H5K0GKQA6oAaOqf6-CHfeC531dI_a0EGGxB6sAF6Nw7tdFJBZusltRAeo0SIvewFQ/exec';

// ===== PAGE ELEMENTS =====
const lookupCard = document.getElementById('lookupCard');
const lookupForm = document.getElementById('lookupForm');
const lookupMessage = document.getElementById('lookupMessage');
const detailsCard = document.getElementById('detailsCard');
const detailsMessage = document.getElementById('detailsMessage');
const detailsTitle = document.getElementById('detailsTitle');
const bookingIdInput = document.getElementById('bookingId');
const emailInput = document.getElementById('email');
const errId = document.getElementById('errId');
const errEmail = document.getElementById('errEmail');
const findBtn = document.getElementById('findBtn');
const cancelBtn = document.getElementById('cancelBtn');
const backBtn = document.getElementById('backBtn');

// Lookup ke baad yahan wohi ID/email rehti hai jo customer ne likhi thi
let current = null;

// ===== HELPERS =====
function showMessage(element, type, text) {
  element.className = 'alert alert-' + type;
  element.textContent = text;
}

function hideMessage(element) {
  element.className = 'alert hidden';
  element.textContent = '';
}

function formatDate(dateString) {
  const parts = dateString.split('-');
  if (parts.length !== 3) return dateString;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

async function callApi(payload) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  return response.json();
}

function showBooking(booking) {
  document.getElementById('dBookingId').textContent = 'Booking ID: ' + booking.bookingId;
  document.getElementById('dName').textContent = booking.name;
  document.getElementById('dService').textContent = booking.service;
  document.getElementById('dDate').textContent = formatDate(booking.date);
  document.getElementById('dTime').textContent = booking.time;
  document.getElementById('dStatus').textContent = booking.status;
}

// ===== STEP 1: FIND THE BOOKING =====
lookupForm.addEventListener('submit', async function (event) {
  event.preventDefault();
  hideMessage(lookupMessage);
  errId.textContent = '';
  errEmail.textContent = '';

  const bookingId = bookingIdInput.value.trim();
  const email = emailInput.value.trim();

  let valid = true;
  if (!bookingId) {
    errId.textContent = 'Please enter your Booking ID.';
    valid = false;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errEmail.textContent = 'Please enter a valid email address.';
    valid = false;
  }
  if (!valid) return;

  findBtn.disabled = true;
  findBtn.textContent = 'Searching...';

  try {
    const data = await callApi({ action: 'lookupBooking', bookingId: bookingId, email: email });

    if (!data.success) {
      showMessage(lookupMessage, 'error', data.message || 'We could not find your booking.');
      return;
    }

    current = { bookingId: bookingId, email: email };
    showBooking(data.booking);
    detailsTitle.textContent = 'Your booking';
    hideMessage(detailsMessage);

    if (data.canCancel) {
      cancelBtn.classList.remove('hidden');
    } else {
      cancelBtn.classList.add('hidden');
      showMessage(detailsMessage, 'info', data.reason || 'This booking cannot be cancelled.');
    }

    lookupCard.classList.add('hidden');
    detailsCard.classList.remove('hidden');
  } catch (err) {
    showMessage(lookupMessage, 'error', 'Could not reach the server. Please check your internet connection and try again.');
  } finally {
    findBtn.disabled = false;
    findBtn.textContent = 'Find My Booking';
  }
});

// ===== STEP 2: CANCEL =====
cancelBtn.addEventListener('click', async function () {
  if (!current) return;
  if (!window.confirm('Are you sure you want to cancel this appointment?')) return;

  cancelBtn.disabled = true;
  cancelBtn.textContent = 'Cancelling...';
  hideMessage(detailsMessage);

  try {
    const result = await callApi({
      action: 'cancelBooking',
      bookingId: current.bookingId,
      email: current.email
    });

    if (result && result.success) {
      document.getElementById('dStatus').textContent = 'Cancelled';
      detailsTitle.textContent = 'Your booking has been cancelled';
      cancelBtn.classList.add('hidden');
      showMessage(detailsMessage, 'success', 'Done. A confirmation email has been sent to you.');
    } else {
      showMessage(detailsMessage, 'error', (result && result.message) ? result.message : 'The booking could not be cancelled.');
    }
  } catch (err) {
    showMessage(detailsMessage, 'error', 'Could not reach the server. Your booking was not cancelled.');
  } finally {
    cancelBtn.disabled = false;
    cancelBtn.textContent = 'Cancel This Appointment';
  }
});

// ===== BACK =====
backBtn.addEventListener('click', function () {
  current = null;
  lookupForm.reset();
  hideMessage(lookupMessage);
  detailsCard.classList.add('hidden');
  lookupCard.classList.remove('hidden');
});
