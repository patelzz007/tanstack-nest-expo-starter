import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from "@nestjs/swagger";

const DOCS_PATH = "docs";
/** The first version of OpenAPI that has a place for QUERY. Swagger leaves those routes out of older documents. */
const OPENAPI_VERSION = "3.2.0";

/** Serves the API's documentation at `/docs`, and as JSON at `/docs-json`. It is built when it is first asked for. */
export function setUpApiDocs(app: INestApplication): void {
  const config = new DocumentBuilder().setTitle("API").setVersion("0.0.1").setOpenAPIVersion(OPENAPI_VERSION).build();

  SwaggerModule.setup(DOCS_PATH, app, (): OpenAPIObject => SwaggerModule.createDocument(app, config));
}
