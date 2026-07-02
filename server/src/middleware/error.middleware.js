export const errorMiddleware = (err, req, res, next) => {
  console.error(err);

  const statusCode = err.statusCode || err.status || 500;
  const message = err.message || "Something went wrong on server side";

  return res.status(statusCode).json({
    status: false,
    message: message,
  });
};
