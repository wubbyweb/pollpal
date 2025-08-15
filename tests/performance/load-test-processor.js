// Load test processor for Artillery
module.exports = {
  setRandomString,
  setRandomInt,
  logResponse
};

function setRandomString(requestParams, context, ee, next) {
  context.vars.randomString = () => Math.random().toString(36).substring(2, 15);
  return next();
}

function setRandomInt(requestParams, context, ee, next) {
  context.vars.randomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
  return next();
}

function logResponse(requestParams, response, context, ee, next) {
  console.log(`Response status: ${response.statusCode}`);
  return next();
}