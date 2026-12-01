/**
 * Author: December Rain Gomez
 * Date: November 30, 2026
 * Assignment Title: CSAPPD1 Final Project - Thesis Repository Search Engine
 */

const errorHandler = (error, req, res, next) => {
  if (error.type === 'entity.parse.failed') {
    res.status(400).json({ message: 'Request body must be valid JSON' });
    return;
  }

  if (error.name === 'ValidationError' || error.name === 'CastError') {
    const details = Object.values(error.errors || {}).map((item) => item.message);
    res.status(400).json({ message: 'Validation failed', errors: details });
    return;
  }

  console.error('Unhandled API error:', error.message);
  res.status(500).json({ message: 'Internal server error' });
};

module.exports = { errorHandler };
