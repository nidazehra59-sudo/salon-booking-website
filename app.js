// ===== SETTINGS =====
// Apne deployed Web App ka URL yahan quotes ke andar paste karein.
// URL "https://script.google.com/macros/s/.../exec" jaisa hona chahiye.
const API_URL = 'https://script.google.com/macros/s/AKfycbyM6H5K0GKQA6oAaOqf6-CHfeC531dI_a0EGGxB6sAF6Nw7tdFJBZusltRAeo0SIvewFQ/exec';
const SALON_NAME = 'Glow Studio';

// ===== PAGE ELEMENTS =====
const form = document.getElementById('bookingForm');
const formCard = document.getElementById('formCard');
const confirmCard = document.getElementById('confirmCard');
const formMessage = document.getElementById('formMessage');
const pdfMessage = document.getElementById('pdfMessage');
const submitBtn = document.getElementById('submitBtn');
const downloadPdfBtn = document.getElementById('downloadPdfBtn');
const newBookingBtn = document.getElementById('newBookingBtn');

const nameInput = document.getElementById('fullName');
const emailInput = document.getElementById('email');
const phoneInput = document.getElementById('phone');
const serviceSelect = document.getElementById('service');
const dateInput = document.getElementById('date');
const timeSelect = document.getElementById('time');
const slotHelp = document.getElementById('slotHelp');

// Sirf successful booking ke baad is mein data aata hai
let lastBooking = null;
let slotRequestId = 0;

// ===== SMALL HELPERS =====
function isConfigured() {
  return API_URL && API_URL.indexOf('PASTE_') !== 0;
}

function showMessage(element, type, text) {
  element.className = 'alert alert-' + type;
  element.textContent = text;
}

function hideMessage(element) {
  element.className = 'alert hidden';
  element.textContent = '';
}

function todayString() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + month + '-' + day;
}

function formatDate(dateString) {
  const parts = dateString.split('-');
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function setFieldError(input, errorId, message) {
  document.getElementById(errorId).textContent = message;
  if (message) {
    input.classList.add('invalid');
    input.setAttribute('aria-invalid', 'true');
  } else {
    input.classList.remove('invalid');
    input.removeAttribute('aria-invalid');
  }
}

function setSubmitting(isSubmitting) {
  submitBtn.disabled = isSubmitting;
  submitBtn.textContent = isSubmitting ? 'Booking...' : 'Book Appointment';
}

// ===== DATE PICKER: past dates are not allowed =====
dateInput.min = todayString();

// ===== LOAD TIME SLOTS FROM THE BACKEND =====
function renderSlots(allSlots, bookedSlots, pastSlots, previousValue) {
  timeSelect.innerHTML = '';

  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Select a time slot';
  timeSelect.appendChild(placeholder);

  let availableCount = 0;
  allSlots.forEach(function (slot) {
    const option = document.createElement('option');
    option.value = slot;
    if (bookedSlots.indexOf(slot) !== -1) {
      option.textContent = slot + ' (Booked)';
      option.disabled = true;
    } else if (pastSlots.indexOf(slot) !== -1) {
      option.textContent = slot + ' (Passed)';
      option.disabled = true;
    } else {
      option.textContent = slot;
      availableCount++;
    }
    timeSelect.appendChild(option);
  });

  timeSelect.disabled = availableCount === 0;

  if (availableCount === 0) {
    placeholder.textContent = 'No slots available';
    slotHelp.textContent = 'No time slots are available on this date. Please choose another date.';
  } else {
    slotHelp.textContent = availableCount + ' slot(s) available.';
    // Pehle chuna hua slot sirf tab rakho jab wo ab bhi available ho
    if (previousValue && bookedSlots.indexOf(previousValue) === -1 && pastSlots.indexOf(previousValue) === -1) {
      timeSelect.value = previousValue;
    }
  }
}

async function loadSlots(date) {
  const requestId = ++slotRequestId;
  const previousValue = timeSelect.value;

  if (!isConfigured()) {
    timeSelect.innerHTML = '<option value="">Slots unavailable</option>';
    timeSelect.disabled = true;
    showMessage(formMessage, 'error', 'The booking system is not connected yet. Please set the backend URL in app.js.');
    return;
  }

  timeSelect.disabled = true;
  timeSelect.innerHTML = '<option value="">Loading available slots...</option>';
  slotHelp.textContent = '';

  try {
    const response = await fetch(API_URL + '?action=slots&date=' + encodeURIComponent(date));
    const data = await response.json();

    // Agar is dauran date dobara badal gayi ho to purana jawab ignore karo
    if (requestId !== slotRequestId) return;

    if (!data.success) {
      throw new Error(data.message || 'Could not load time slots.');
    }
    if (data.closed) {
      timeSelect.innerHTML = '<option value="">Salon closed</option>';
      timeSelect.disabled = true;
      slotHelp.textContent = 'The salon is closed on this date. Please choose another date.';
      return;
    }
    renderSlots(data.allSlots, data.bookedSlots, data.pastSlots || [], previousValue);
  } catch (err) {
    if (requestId !== slotRequestId) return;
    timeSelect.innerHTML = '<option value="">Slots unavailable</option>';
    timeSelect.disabled = true;
    slotHelp.textContent = 'Could not load time slots. Please check your internet connection and try again.';
  }
}

dateInput.addEventListener('change', function () {
  setFieldError(dateInput, 'errDate', '');
  setFieldError(timeSelect, 'errTime', '');
  if (!dateInput.value) {
    timeSelect.innerHTML = '<option value="">Select a date first</option>';
    timeSelect.disabled = true;
    slotHelp.textContent = '';
    return;
  }
  if (dateInput.value < todayString()) {
    setFieldError(dateInput, 'errDate', 'Past dates cannot be booked.');
    timeSelect.innerHTML = '<option value="">Select a valid date first</option>';
    timeSelect.disabled = true;
    return;
  }
  loadSlots(dateInput.value);
});

// ===== FORM VALIDATION =====
function validateForm() {
  let valid = true;

  if (!nameInput.value.trim()) {
    setFieldError(nameInput, 'errName', 'Please enter your full name.');
    valid = false;
  } else {
    setFieldError(nameInput, 'errName', '');
  }

  const email = emailInput.value.trim();
  if (!email) {
    setFieldError(emailInput, 'errEmail', 'Please enter your email address.');
    valid = false;
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    setFieldError(emailInput, 'errEmail', 'Please enter a valid email address.');
    valid = false;
  } else {
    setFieldError(emailInput, 'errEmail', '');
  }

  const phone = phoneInput.value.trim();
  if (!phone) {
    setFieldError(phoneInput, 'errPhone', 'Please enter your contact number.');
    valid = false;
  } else if (!/^[0-9+\-\s()]{7,20}$/.test(phone)) {
    setFieldError(phoneInput, 'errPhone', 'Please enter a valid contact number.');
    valid = false;
  } else {
    setFieldError(phoneInput, 'errPhone', '');
  }

  if (!serviceSelect.value) {
    setFieldError(serviceSelect, 'errService', 'Please select a service.');
    valid = false;
  } else {
    setFieldError(serviceSelect, 'errService', '');
  }

  if (!dateInput.value) {
    setFieldError(dateInput, 'errDate', 'Please select an appointment date.');
    valid = false;
  } else if (dateInput.value < todayString()) {
    setFieldError(dateInput, 'errDate', 'Past dates cannot be booked.');
    valid = false;
  } else {
    setFieldError(dateInput, 'errDate', '');
  }

  if (!timeSelect.value) {
    setFieldError(timeSelect, 'errTime', 'Please select a time slot.');
    valid = false;
  } else {
    setFieldError(timeSelect, 'errTime', '');
  }

  return valid;
}

// Jab user dobara type kare to us field ka error hata do
[
  [nameInput, 'errName'],
  [emailInput, 'errEmail'],
  [phoneInput, 'errPhone'],
  [serviceSelect, 'errService'],
  [timeSelect, 'errTime']
].forEach(function (pair) {
  pair[0].addEventListener('input', function () {
    setFieldError(pair[0], pair[1], '');
  });
});

// ===== SUBMIT BOOKING =====
form.addEventListener('submit', async function (event) {
  event.preventDefault();
  hideMessage(formMessage);

  if (!validateForm()) {
    showMessage(formMessage, 'error', 'Please correct the highlighted fields and try again.');
    return;
  }
  if (!isConfigured()) {
    showMessage(formMessage, 'error', 'The booking system is not connected yet. Please set the backend URL in app.js.');
    return;
  }

  setSubmitting(true);
  showMessage(formMessage, 'info', 'Submitting your booking, please wait...');

  const bookingDate = dateInput.value;

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      // text/plain use karne se browser extra permission check (preflight) nahi karta
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'book',
        name: nameInput.value.trim(),
        email: emailInput.value.trim(),
        phone: phoneInput.value.trim(),
        service: serviceSelect.value,
        date: dateInput.value,
        time: timeSelect.value
      })
    });
    const result = await response.json();

    if (result && result.success && result.booking) {
      showConfirmation(result.booking);
    } else {
      const message = result && result.message
        ? result.message
        : 'Something went wrong. Your booking was not saved. Please try again.';
      showMessage(formMessage, 'error', message);
    }
  } catch (err) {
    showMessage(formMessage, 'error', 'Could not reach the server. Your booking was not confirmed. Please try again.');
  } finally {
    setSubmitting(false);
  }

  // Success ho ya reject, availability dobara load karo
  loadSlots(bookingDate);
});

// ===== CONFIRMATION (only after backend confirms) =====
function showConfirmation(booking) {
  lastBooking = booking;

  document.getElementById('confirmBookingId').textContent = 'Booking ID: ' + booking.bookingId;
  document.getElementById('confName').textContent = booking.name;
  document.getElementById('confService').textContent = booking.service;
  document.getElementById('confDate').textContent = formatDate(booking.date);
  document.getElementById('confTime').textContent = booking.time;
  document.getElementById('confStatus').textContent = booking.status;

  hideMessage(formMessage);
  hideMessage(pdfMessage);
  downloadPdfBtn.disabled = false;
  formCard.classList.add('hidden');
  confirmCard.classList.remove('hidden');
  confirmCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

newBookingBtn.addEventListener('click', function () {
  lastBooking = null;
  form.reset();
  timeSelect.innerHTML = '<option value="">Select a date first</option>';
  timeSelect.disabled = true;
  slotHelp.textContent = '';
  hideMessage(formMessage);
  hideMessage(pdfMessage);
  confirmCard.classList.add('hidden');
  formCard.classList.remove('hidden');
  nameInput.focus();
});

// ===== PDF VOUCHER =====
function downloadVoucher() {
  hideMessage(pdfMessage);

  if (!lastBooking) {
    showMessage(pdfMessage, 'error', 'No confirmed booking found. Please make a booking first.');
    return;
  }

  try {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      throw new Error('PDF library is not loaded. Please check your internet connection and refresh the page.');
    }

    const jsPDF = window.jspdf.jsPDF;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const b = lastBooking;

    // Header band
    doc.setFillColor(168, 87, 95);
    doc.rect(0, 0, 210, 42, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(26);
    doc.text(SALON_NAME, 105, 20, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(13);
    doc.text('Appointment Voucher', 105, 31, { align: 'center' });

    // Booking ID box
    doc.setTextColor(47, 42, 40);
    doc.setFillColor(243, 225, 224);
    doc.roundedRect(40, 54, 130, 20, 3, 3, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text('BOOKING ID', 105, 61, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text(String(b.bookingId), 105, 70, { align: 'center' });

    // Details
    const rows = [
      ['Customer Name', b.name],
      ['Service', b.service],
      ['Appointment Date', formatDate(b.date)],
      ['Appointment Time', b.time],
      ['Booking Status', b.status]
    ];

    let y = 92;
    rows.forEach(function (row) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.setTextColor(111, 101, 96);
      doc.text(row[0], 30, y);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(47, 42, 40);
      doc.text(String(row[1]), 180, y, { align: 'right' });
      doc.setDrawColor(231, 220, 213);
      doc.line(30, y + 4, 180, y + 4);
      y += 16;
    });

    // Footer note
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(111, 101, 96);
    doc.text('Please show this voucher at the salon on the day of your appointment.', 105, y + 14, { align: 'center' });
    doc.text('Thank you for choosing ' + SALON_NAME + '.', 105, y + 21, { align: 'center' });

    doc.save('Appointment-Voucher-' + b.bookingId + '.pdf');
    showMessage(pdfMessage, 'success', 'Your voucher has been generated. Please check your downloads folder.');
  } catch (err) {
    showMessage(pdfMessage, 'error', 'The voucher could not be generated. ' + err.message);
  }
}

downloadPdfBtn.addEventListener('click', downloadVoucher);
downloadPdfBtn.disabled = true;
// Page reload ke baad browser purani date khud bhar deta hai (change event nahi chalta).
// Is liye page load hone par agar date pehle se bhari ho to slots dobara load karo.
window.addEventListener('load', function () {
  if (dateInput.value && dateInput.value >= todayString()) {
    loadSlots(dateInput.value);
  }
});
