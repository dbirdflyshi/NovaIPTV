export const mapIptvError = (error: any): string => {
  const status = error.response?.status || error.status;
  const message = error.message || '';

  // Extract status from message if it's in the string (e.g. "status code 884")
  const statusMatch = message.match(/status code (\d+)/i);
  const code = status ? parseInt(status) : (statusMatch ? parseInt(statusMatch[1]) : null);

  if (code === 884) {
    return 'Account Restriction (884): This usually means your account has expired, has too many connections, or your provider has blocked this connection. Check with your provider.';
  }

  if (code === 401) {
    return 'Unauthorized (401): Your username or password is incorrect. Please double-check your credentials.';
  }

  if (code === 403) {
    return 'Forbidden (403): Access is blocked. This might be due to a geo-block or your provider blocking certain apps. A VPN might help.';
  }

  if (code === 404) {
    return 'Not Found (404): The playlist link or server URL is incorrect. Check for typos.';
  }

  if (code === 500) {
    return 'Server Error (500): The IPTV provider\'s server is having internal issues. Try again later.';
  }

  if (code === 503) {
    return 'Service Unavailable (503): The server is overloaded or under maintenance.';
  }

  if (message.includes('ECONNREFUSED')) {
    return 'Connection Refused: The server is offline or the URL is incorrect.';
  }

  if (message.includes('timeout')) {
    return 'Request Timed Out: The server is taking too long to respond. Check if the URL is correct.';
  }

  return message || 'An unexpected connection error occurred.';
};
