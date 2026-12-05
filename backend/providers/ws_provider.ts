import type { ApplicationService } from '@adonisjs/core/types'
import type { Server as HttpServer } from 'node:http'
import ws from '#services/ws'

// Spusti socket.io na rovnakom porte ako HTTP server
export default class WsProvider {
  constructor(protected app: ApplicationService) {}

  async ready() {
    if (this.app.getEnvironment() !== 'web') return

    const server = await this.app.container.make('server')
    ws.boot(server.getNodeServer() as HttpServer)
  }
}
