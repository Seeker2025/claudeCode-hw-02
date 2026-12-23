/* global SwaggerUIBundle, SwaggerUIStandalonePreset */

SwaggerUIBundle({
  url: "/docs/openapi.yaml",
  dom_id: "#swagger-ui",
  deepLinking: true,
  presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
  plugins: [SwaggerUIBundle.plugins.DownloadUrl],
  layout: "StandaloneLayout",
  // By default the page asks validator.swagger.io to check the description.
  validatorUrl: null,
});
