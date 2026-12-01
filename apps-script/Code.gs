function doPost(event) {
  const params = event && event.parameter ? event.parameter : {};
  const requestId = String(params.requestId || '');
  if (!/^[a-f0-9]{32}$/i.test(requestId)) {
    return response_('', false, 'Invalid request.');
  }

  if (String(params.website || '').trim()) {
    return response_(requestId, true, 'Inquiry received.');
  }

  let email;
  let subject;
  let body;
  const recipient = PropertiesService.getScriptProperties().getProperty('INQUIRY_RECIPIENT');
  if (!recipient) return response_(requestId, false, 'Email recipient is not configured.');

  try {
    const inquiry = buildInquiry_(params);
    email = inquiry.email;
    subject = inquiry.subject;
    body = inquiry.body;
  } catch (error) {
    if (!error || error.name !== 'InquiryValidationError') throw error;
    return response_(requestId, false, error.message);
  }

  try {
    MailApp.sendEmail({
      to: recipient,
      replyTo: email,
      subject: subject,
      body: body,
      name: 'The Coast by RAD website'
    });
  } catch (error) {
    Logger.log('Inquiry email failed: ' + error);
    return response_(requestId, false, 'Email delivery failed.');
  }

  return response_(requestId, true, 'Inquiry sent.');
}

function buildInquiry_(params) {
  const invalid = function (message) {
    const error = new Error(message);
    error.name = 'InquiryValidationError';
    return error;
  };
  const field = function (name, maxLength, required) {
    const value = String(params[name] || '').trim();
    if (required && !value) throw invalid('Please complete all required fields.');
    if (value.length > maxLength) throw invalid('One or more fields are too long.');
    return value;
  };
  const validEmail = function (value) {
    return value.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);
  };
  const lines = [];
  let email;
  let subject;

  if (params.formType === 'contact') {
    const name = field('name', 120, true);
    email = field('email', 254, true);
    const phone = field('phone', 40, false);
    const topic = field('topic', 80, true);
    const preferredDate = field('preferredDate', 20, false);
    const startTime = field('startTime', 10, false);
    const endTime = field('endTime', 10, false);
    const guests = field('guests', 5, false);
    const notes = field('notes', 1500, false);
    if (!validEmail(email)) throw invalid('Please enter a valid email address.');
    if (params.consent !== 'on') throw invalid('Please agree to be contacted.');
    if (['Room reservation', 'Event or celebration'].includes(topic) &&
        (!preferredDate || !/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime))) {
      throw invalid('Please provide the preferred date and time window.');
    }
    if (guests && !/^\d{1,5}$/.test(guests)) throw invalid('Please enter a valid guest count.');

    subject = '[Website] Contact inquiry: ' + topic.replace(/[\r\n]/g, ' ');
    lines.push(
      'Contact Inquiry',
      '',
      'Name: ' + name,
      'Email: ' + email,
      'Phone: ' + (phone || '-'),
      'Topic: ' + topic,
      'Preferred date: ' + (preferredDate || 'Not specified'),
      'Duration: ' + (startTime && endTime ? startTime + ' to ' + endTime : 'Not specified'),
      'Number of guests: ' + (guests || 'Not specified'),
      'Notes: ' + (notes || '-')
    );
  } else if (params.formType === 'reservation') {
    const room = field('room', 100, true);
    const checkIn = field('checkIn', 10, true);
    const checkInTime = field('checkInTime', 10, true);
    const checkOut = field('checkOut', 10, true);
    const checkOutTime = field('checkOutTime', 10, true);
    const nights = field('nights', 4, true);
    const guests = field('guests', 3, true);
    const estimatedTotal = field('estimatedTotal', 200, true);
    const firstName = field('firstName', 80, true);
    const lastName = field('lastName', 80, true);
    email = field('email', 254, true);
    const mobile = field('mobile', 40, true);
    const requests = field('requests', 1500, false);
    if (!validEmail(email)) throw invalid('Please enter a valid email address.');
    if (params.consent !== 'on') throw invalid('Please agree to be contacted.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut) ||
        !/^\d{1,3}$/.test(nights) || Number(nights) < 1 ||
        !/^\d{1,2}$/.test(guests) || Number(guests) < 1 ||
        !/^\d{2}:\d{2}$/.test(checkInTime) || !/^\d{2}:\d{2}$/.test(checkOutTime)) {
      throw invalid('Please check your reservation details.');
    }

    subject = '[Website] Reservation inquiry: ' + room.replace(/[\r\n]/g, ' ');
    lines.push(
      'Reservation Inquiry',
      '',
      'Room: ' + room,
      'Check-in: ' + checkIn + ' at ' + checkInTime,
      'Check-out: ' + checkOut + ' at ' + checkOutTime,
      'Nights: ' + nights,
      'Guests: ' + guests,
      'Estimated room total: ' + estimatedTotal,
      '',
      'Name: ' + firstName + ' ' + lastName,
      'Email: ' + email,
      'Mobile: ' + mobile,
      'Special requests: ' + (requests || '-')
    );
  } else {
    throw invalid('Unsupported inquiry form.');
  }

  return { email: email, subject: subject, body: lines.join('\n') };
}

function response_(requestId, success, message) {
  const payload = JSON.stringify({
    type: 'coastInquiryResult',
    requestId: requestId,
    success: success,
    message: message
  });
  const html = '<!doctype html><html><body><script>window.top.postMessage(' +
    payload + ', "*");</script></body></html>';
  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
