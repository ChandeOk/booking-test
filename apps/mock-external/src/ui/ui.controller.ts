import { Controller, Get, Header } from '@nestjs/common';
import { renderMockHomePage } from './mock-home.page';

/**
 * Serves the placeholder UI of the mock external system.
 *
 * @remarks See {@link http://localhost:3002/docs/getting-started#mock-external | Mock external system}.
 */
@Controller()
export class UiController {
  /**
   * Renders the mock external system home page.
   *
   * @returns HTML document describing the service and the API URL it targets.
   * @remarks See {@link http://localhost:3002/docs/getting-started#mock-external | Mock external system}.
   */
  @Get()
  @Header('Content-Type', 'text/html; charset=utf-8')
  renderHome(): string {
    return renderMockHomePage();
  }
}
