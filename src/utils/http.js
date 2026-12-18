function fail(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function sendError(res, error) {
  if (error?.name === 'ZodError') {
    const issues = error.issues || error.errors || [];
    const message = issues
      .map((issue) => {
        const path = Array.isArray(issue.path) ? issue.path.join('.') : '';
        return path ? `${path}: ${issue.message}` : issue.message;
      })
      .join('; ');
    return res.status(400).json({
      success: false,
      message: message || 'Invalid input',
    });
  }

  if (error?.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid id',
    });
  }

  const status = error.statusCode || 500;
  if (status >= 500) {
    console.error(error);
  }

  return res.status(status).json({
    success: false,
    message: status >= 500 && !error.statusCode ? 'Server error' : error.message || 'Server error',
  });
}

module.exports = { fail, sendError };
