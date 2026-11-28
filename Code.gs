// ===== SETTINGS =====
// Sheet tab ka naam
const SHEET_NAME = 'Bookings';

// Sheet ke column headings (English mein)
const HEADERS = [
  'Booking ID',
  'Customer Name',
  'Email',
  'Contact Number',
  'Service',
  'Appointment Date',
  'Appointment Time',
  'Booking Status',
  'Created At'
];

// ===== ONE-TIME SETUP =====
// Ye function sirf ek dafa manually run karna hai
function setupSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);

  // Agar Bookings tab nahi hai to bana do
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }

  // Pehli row mein headers likho
  sheet.getRange(1, 1, 1, HEADERS.length)
    .setValues([HEADERS])
    .setFontWeight('bold')
    .setBackground('#f3e5e1');

  sheet.setFrozenRows(1);

  // Date, time aur Created At ko plain text rakho,
  // taake Google Sheets unhein khud se badal na de
  sheet.getRange('F:G').setNumberFormat('@');
  sheet.getRange('I:I').setNumberFormat('@');

  Logger.log('Setup complete. Sheet "' + SHEET_NAME + '" is ready.');
}
// ===== MORE SETTINGS =====
const SALON_NAME = 'Glow Studio';

const SLOT_TIMES = [
  '10:00 AM', '11:00 AM', '12:00 PM', '01:00 PM',
  '02:00 PM', '03:00 PM', '04:00 PM', '05:00 PM'
];

// ===== HELPER FUNCTIONS =====
// Backend ka jawab JSON format mein bhejta hai
function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getSheet() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet) {
    throw new Error('Bookings sheet not found. Please run setupSheet first.');
  }
  return sheet;
}

// Kisi date par jo times occupied hain unki list deta hai.
// Cancelled bookings ko ginta nahi, to unka slot dobara khul jata hai.
function getBookedTimes(date) {
  const sheet = getSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const rows = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  const booked = [];

  rows.forEach(function (row) {
    const rowDate = String(row[5]);
    const rowTime = String(row[6]);
    const rowStatus = String(row[7]);
    if (rowDate === date && rowStatus !== 'Cancelled') {
      booked.push(rowTime);
    }
  });

  return booked;
}


function testGetBookedTimes() {
  Logger.log(getBookedTimes('2026-11-25'));
}
// ===== SERVICES =====
const SERVICES = ['Haircut', 'Hair Styling', 'Facial', 'Hair Colour'];

// ===== VALIDATION =====
// Frontend ke ilawa backend bhi data check karta hai
function validateBooking(data) {
  const name = String(data.name || '').trim();
  const email = String(data.email || '').trim();
  const phone = String(data.phone || '').trim();
  const service = String(data.service || '').trim();
  const date = String(data.date || '').trim();
  const time = String(data.time || '').trim();

  if (!name || !email || !phone || !service || !date || !time) {
    return 'Please fill in all required fields.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Please enter a valid email address.';
  }
  if (!/^[0-9+\-\s()]{7,20}$/.test(phone)) {
    return 'Please enter a valid contact number.';
  }
  if (SERVICES.indexOf(service) === -1) {
    return 'Please select a valid service.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return 'Please select a valid date.';
  }
  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  if (date < today) {
    return 'Past dates cannot be booked.';
  }
  if (SLOT_TIMES.indexOf(time) === -1) {
    return 'Please select a valid time slot.';
  }
  return null; // null ka matlab: sab theek hai
}

// ===== UNIQUE BOOKING ID =====
function generateBookingId(sheet) {
  const lastRow = sheet.getLastRow();
  const existing = lastRow < 2
    ? []
    : sheet.getRange(2, 1, lastRow - 1, 1).getValues().map(function (r) { return String(r[0]); });

  let id;
  do {
    id = 'BK-' + Utilities.getUuid().replace(/-/g, '').substring(0, 8).toUpperCase();
  } while (existing.indexOf(id) !== -1);
  return id;
}

// ===== CREATE BOOKING (lock ke sath) =====
function createBooking(data) {
  const errorMessage = validateBooking(data);
  if (errorMessage) {
    return { success: false, message: errorMessage };
  }

  // Lock lo: ek waqt mein sirf ek request aage jayegi
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (e) {
    return { success: false, message: 'The server is busy. Please try again.' };
  }

  try {
    const date = String(data.date).trim();
    const time = String(data.time).trim();

    // Sheet ke latest records dekho
    if (getBookedTimes(date).indexOf(time) !== -1) {
      return {
        success: false,
        code: 'SLOT_TAKEN',
        message: 'This time slot is already booked. Please book another time.'
      };
    }

    const sheet = getSheet();
    const bookingId = generateBookingId(sheet);
    const createdAt = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');

    const row = [
      bookingId,
      String(data.name).trim(),
      String(data.email).trim(),
      String(data.phone).trim(),
      String(data.service).trim(),
      date,
      time,
      'Pending',
      createdAt
    ];

    const newRowNumber = sheet.getLastRow() + 1;
    // Poori row ko plain text rakho (phone ka 0 na ghayab ho)
    sheet.getRange(newRowNumber, 1, 1, HEADERS.length).setNumberFormat('@');
    sheet.getRange(newRowNumber, 1, 1, HEADERS.length).setValues([row]);
    SpreadsheetApp.flush(); // Sheet mein foran save karo

    return {
      success: true,
      message: 'Your appointment has been booked successfully!',
      booking: {
        bookingId: bookingId,
        name: row[1],
        service: row[4],
        date: date,
        time: time,
        status: 'Pending'
      }
    };
  } catch (err) {
    return { success: false, message: 'Server error: ' + err.message };
  } finally {
    // Error aaye ya na aaye, lock lazmi release hoga
    lock.releaseLock();
  }
}



// ===== TEST FUNCTION =====
function testCreateBooking() {
  const result = createBooking({
    name: 'Test Customer',
    email: 'test@example.com',
    phone: '03001234567',
    service: 'Haircut',
    date: '2026-12-25',
    time: '10:00 AM'
  });
  Logger.log(JSON.stringify(result));
}
// ===== ADMIN: ALL BOOKINGS =====
function getAllBookings() {
  const sheet = getSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const rows = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  const bookings = rows.map(function (row) {
    return {
      bookingId: String(row[0]),
      name: String(row[1]),
      email: String(row[2]),
      phone: String(row[3]),
      service: String(row[4]),
      date: String(row[5]),
      time: String(row[6]),
      status: String(row[7]),
      createdAt: String(row[8])
    };
  });

  bookings.reverse(); // Nayi bookings pehle nazar aayen
  return bookings;
}

// ===== ADMIN: UPDATE STATUS =====
const ALLOWED_STATUSES = ['Pending', 'Confirmed', 'Cancelled'];

function updateBookingStatus(bookingId, newStatus) {
  if (!bookingId || ALLOWED_STATUSES.indexOf(newStatus) === -1) {
    return { success: false, message: 'Invalid booking ID or status.' };
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (e) {
    return { success: false, message: 'The server is busy. Please try again.' };
  }

  try {
    const sheet = getSheet();
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      return { success: false, message: 'Booking not found.' };
    }

    const rows = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
    let targetIndex = -1;
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === String(bookingId)) {
        targetIndex = i;
        break;
      }
    }
    if (targetIndex === -1) {
      return { success: false, message: 'Booking not found.' };
    }

    const target = rows[targetIndex];
    const oldStatus = String(target[7]);
    const date = String(target[5]);
    const time = String(target[6]);

    // Cancelled booking ko dobara active karna ho to dekho ke
    // is dauran koi aur ne wohi slot to nahi le liya
    if (oldStatus === 'Cancelled' && newStatus !== 'Cancelled') {
      for (let j = 0; j < rows.length; j++) {
        if (j !== targetIndex &&
            String(rows[j][5]) === date &&
            String(rows[j][6]) === time &&
            String(rows[j][7]) !== 'Cancelled') {
          return {
            success: false,
            message: 'This time slot is already booked. Please book another time.'
          };
        }
      }
    }

    sheet.getRange(targetIndex + 2, 8).setValue(newStatus);
    SpreadsheetApp.flush();

    return {
      success: true,
      message: 'Status updated successfully.',
      bookingId: bookingId,
      status: newStatus
    };
  } catch (err) {
    return { success: false, message: 'Server error: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

// ===== READ REQUESTS (GET) =====
function doGet(e) {
  try {
    const action = e.parameter.action;

    if (action === 'slots') {
      const date = e.parameter.date;
      if (!date) {
        return jsonResponse({ success: false, message: 'Date is required.' });
      }
      return jsonResponse({
        success: true,
        date: date,
        allSlots: SLOT_TIMES,
        bookedSlots: getBookedTimes(date)
      });
    }

    if (action === 'bookings') {
      return jsonResponse({ success: true, bookings: getAllBookings() });
    }

    if (action === 'config') {
      return jsonResponse({
        success: true,
        salonName: SALON_NAME,
        services: SERVICES
      });
    }

    return jsonResponse({ success: false, message: 'Unknown action.' });
  } catch (err) {
    return jsonResponse({ success: false, message: 'Server error: ' + err.message });
  }
}

// ===== WRITE REQUESTS (POST) =====
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);

    if (body.action === 'book') {
      return jsonResponse(createBooking(body));
    }

    if (body.action === 'updateStatus') {
      return jsonResponse(updateBookingStatus(body.bookingId, body.status));
    }

    return jsonResponse({ success: false, message: 'Unknown action.' });
  } catch (err) {
    return jsonResponse({ success: false, message: 'Server error: ' + err.message });
  }
}

// ===== TEST FUNCTIONS =====
function testGetAllBookings() {
  Logger.log(JSON.stringify(getAllBookings()));
}

function testUpdateStatus() {
  const all = getAllBookings();
  if (all.length === 0) {
    Logger.log('No bookings found. Run testCreateBooking first.');
    return;
  }
  const id = all[0].bookingId;
  Logger.log(JSON.stringify(updateBookingStatus(id, 'Confirmed')));
}