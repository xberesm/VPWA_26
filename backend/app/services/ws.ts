import { Server } from 'socket.io'
import type { Server as HttpServer } from 'node:http'
import { Secret } from '@adonisjs/core/helpers'
import db from '@adonisjs/lucid/services/db'
import type User from '#models/user'

export const STATUSES = ['online', 'dnd', 'offline'] as const
export type UserStatus = (typeof STATUSES)[number]

const isMember = async (channelId: number, userId: number) =>
  !!(await db
    .from('channel_members')
    .where('channel_id', channelId)
    .where('user_id', userId)
    .first())

// Real-time vrstva (socket.io) - UC2, UC3, UC8, UC9, UC11
class Ws {
  private io: Server | null = null

  // Stav pripojenych pouzivatelov a pocet ich socketov (karty/okna)
  private statuses = new Map<number, UserStatus>()
  private connections = new Map<number, number>()

  boot(httpServer: HttpServer) {
    if (this.io) return

    this.io = new Server(httpServer, { cors: { origin: true } })

    // Overenie rovnakeho Bearer tokenu ako pri REST API
    this.io.use(async (socket, next) => {
      // Model sa nacita az po starte aplikacie (hash sluzba musi byt pripravena)
      const { default: User } = await import('#models/user')
      const token: unknown = socket.handshake.auth?.token
      const accessToken =
        typeof token === 'string' ? await User.accessTokens.verify(new Secret(token)) : null
      const user = accessToken ? await User.find(accessToken.tokenableId) : null

      if (!user) return next(new Error('Unauthorized'))

      socket.data.user = user
      socket.data.typingIn = new Set<number>()
      next()
    })

    this.io.on('connection', (socket) => {
      const user: User = socket.data.user
      const typingIn: Set<number> = socket.data.typingIn

      void socket.join(`user:${user.id}`)
      this.connections.set(user.id, (this.connections.get(user.id) ?? 0) + 1)
      this.setStatus(user.id, user.status as UserStatus)

      // UC9 - zmena stavu (ulozi sa aj do DB)
      socket.on('status', async (status: unknown, ack?: (ok: boolean) => void) => {
        if (!STATUSES.includes(status as UserStatus)) return ack?.(false)

        await db.from('users').where('id', user.id).update({ status })
        user.status = status as UserStatus
        this.setStatus(user.id, user.status as UserStatus)
        ack?.(true)
      })

      // UC11 - rozpisana sprava (prazdny text = prestal pisat)
      socket.on('typing', async (payload: { channelId?: unknown; text?: unknown }) => {
        const channelId = Number(payload?.channelId)
        const text = typeof payload?.text === 'string' ? payload.text.slice(0, 5000) : ''

        if (!Number.isInteger(channelId) || !(await isMember(channelId, user.id))) return

        if (text) typingIn.add(channelId)
        else typingIn.delete(channelId)

        await this.toChannel(channelId, 'typing', {
          channelId,
          userId: user.id,
          nickname: user.nickname,
          text,
        })
      })

      socket.on('disconnect', () => {
        for (const channelId of typingIn) {
          void this.toChannel(channelId, 'typing', {
            channelId,
            userId: user.id,
            nickname: user.nickname,
            text: '',
          })
        }

        const left = (this.connections.get(user.id) ?? 1) - 1

        if (left > 0) {
          this.connections.set(user.id, left)
        } else {
          this.connections.delete(user.id)
          this.setStatus(user.id, 'offline')
        }
      })
    })
  }

  // Odpojeny pouzivatel je vzdy offline
  statusOf(userId: number): UserStatus {
    return this.statuses.get(userId) ?? 'offline'
  }

  private setStatus(userId: number, status: UserStatus) {
    if (this.connections.has(userId)) this.statuses.set(userId, status)
    else this.statuses.delete(userId)

    this.io?.emit('user:status', { userId, status: this.statusOf(userId) })
  }

  // Pouzivatelom v stave offline sa nic nedoruci
  toUsers(userIds: number[], event: string, payload: unknown = {}) {
    for (const userId of userIds) {
      if (this.statusOf(userId) !== 'offline') {
        this.io?.to(`user:${userId}`).emit(event, payload)
      }
    }
  }

  async memberIds(channelId: number): Promise<number[]> {
    const rows = await db.from('channel_members').where('channel_id', channelId).select('user_id')
    return rows.map((row) => Number(row.user_id))
  }

  async toChannel(channelId: number, event: string, payload: unknown = {}) {
    this.toUsers(await this.memberIds(channelId), event, payload)
  }

  broadcast(event: string, payload: unknown = {}) {
    this.io?.emit(event, payload)
  }
}

export default new Ws()
