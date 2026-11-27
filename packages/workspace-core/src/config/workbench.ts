import { fail, ok, type Result } from '@workbench/shared'
import { asObject, type JsonObject } from '../manifest/json-read'
import { parseJsonc } from '../manifest/jsonc'
import { normalizeRelativePath } from '../relative-path'
import {
  array,
  FieldError,
  invalid,
  object,
  oneOf,
  optionalArray,
  optionalText,
  text
} from './field-read'
import { WORKBENCH_LIMITS } from './workbench-limits'
import {
  isProjectId,
  readAppearance,
  readPublish,
  readRelations,
  readUuidMap,
  serializeAppearance,
  serializePublish,
  sortedMap
} from './workbench-extras'
import {
  CREATION_METHODS,
  PACK_KINDS,
  PROJECT_TYPES,
  type WorkbenchBinding,
  type WorkbenchCreatedWith,
  type WorkbenchFile,
  type WorkbenchOwner,
  type WorkbenchPack
} from './workbench.types'

const KEY_MAX = 128

function readPack(value: unknown, index: number): WorkbenchPack {
  const field = `packs[${index}]`
  const obj = object(value, field)
  const raw = text(obj['path'], `${field}.path`)
  const path = raw.trim() ? normalizeRelativePath(raw) : null
  if (path === null) invalid(`${field}.path`, '必须是项目内的相对路径')
  return { path, kind: oneOf(obj['kind'], `${field}.kind`, PACK_KINDS) }
}

function readPacks(value: unknown): WorkbenchPack[] {
  const packs = array(value, 'packs', WORKBENCH_LIMITS.packs).map(readPack)
  const paths = new Set(packs.map((pack) => pack.path.toLowerCase()))
  if (paths.size !== packs.length) invalid('packs', '中有重复的路径')
  return packs
}

function readCreatedWith(value: unknown): WorkbenchCreatedWith {
  const obj = object(value, 'createdWith')
  const template = optionalText(obj['template'], 'createdWith.template')
  const source = optionalText(obj['source'], 'createdWith.source')
  return {
    method: oneOf(obj['method'], 'createdWith.method', CREATION_METHODS),
    ...(template === undefined ? {} : { template }),
    ...(source === undefined ? {} : { source }),
    workbench: text(obj['workbench'] ?? '', 'createdWith.workbench')
  }
}

function readOwner(value: unknown): WorkbenchOwner | undefined {
  if (value === undefined || value === null) return undefined
  const obj = object(value, 'owner')
  return {
    name: text(obj['name'], 'owner.name', WORKBENCH_LIMITS.name),
    accountKey: text(obj['accountKey'], 'owner.accountKey', KEY_MAX),
    salt: text(obj['salt'], 'owner.salt', KEY_MAX)
  }
}

function readBinding(value: unknown, index: number): WorkbenchBinding {
  const field = `bindings[${index}]`
  const obj = object(value, field)
  if (obj['channel'] !== 'pe') invalid(`${field}.channel`, '只支持 pe')
  const componentId = text(obj['componentId'], `${field}.componentId`, KEY_MAX)
  if (!componentId) invalid(`${field}.componentId`, '不能为空')
  return {
    channel: 'pe',
    componentId,
    accountKey: text(obj['accountKey'], `${field}.accountKey`, KEY_MAX),
    uuids: readUuidMap(obj['uuids'], `${field}.uuids`),
    keepUuids: obj['keepUuids'] === true
  }
}

function readTags(value: unknown): string[] {
  return optionalArray(value, 'tags', WORKBENCH_LIMITS.tags).map((tag, i) =>
    text(tag, `tags[${i}]`, WORKBENCH_LIMITS.tag)
  )
}

function readWorkbench(root: JsonObject): WorkbenchFile {
  const id = text(root['id'], 'id')
  if (!isProjectId(id)) invalid('id', '不是有效的项目 ID')
  const name = text(root['name'], 'name', WORKBENCH_LIMITS.name).trim()
  if (!name) invalid('name', '不能为空')
  const owner = readOwner(root['owner'])
  return {
    version: 1,
    id,
    name,
    description: text(root['description'] ?? '', 'description', WORKBENCH_LIMITS.description),
    type: oneOf(root['type'], 'type', PROJECT_TYPES),
    packs: readPacks(root['packs']),
    tags: readTags(root['tags']),
    createdWith: readCreatedWith(root['createdWith']),
    ...(owner ? { owner } : {}),
    bindings: optionalArray(root['bindings'], 'bindings', WORKBENCH_LIMITS.bindings).map(
      readBinding
    ),
    relations: readRelations(root['relations']).filter((r) => r.project !== id.toUpperCase()),
    appearance: readAppearance(root['appearance']),
    publish: readPublish(root['publish'])
  }
}

/** 读取并校验 .mcwb/workbench.json；未知字段丢弃，不合法的关联条目跳过。 */
export function parseWorkbench(source: string): Result<WorkbenchFile> {
  const root = asObject(parseJsonc(source))
  if (!root) {
    return fail('invalid', '.mcwb/workbench.json 不是有效的 JSON 对象', { code: 'invalid_json' })
  }
  if (root['version'] !== 1) {
    return fail('invalid', `不支持的 .mcwb/workbench.json 版本：${String(root['version'])}`, {
      code: 'unsupported_version'
    })
  }
  try {
    return ok(readWorkbench(root))
  } catch (error) {
    if (error instanceof FieldError)
      return fail('invalid', error.message, { code: 'invalid_field' })
    throw error
  }
}

const bindingOut = (b: WorkbenchBinding) => ({
  channel: b.channel,
  componentId: b.componentId,
  accountKey: b.accountKey,
  uuids: Object.keys(b.uuids).length ? sortedMap(b.uuids) : undefined,
  keepUuids: b.keepUuids || undefined
})

/** 按固定键序输出，空的可选部分省略，末尾带换行，便于在 Git 中比较差异。 */
export function serializeWorkbench(file: WorkbenchFile): string {
  const { createdWith, owner } = file
  const ordered = {
    version: file.version,
    id: file.id,
    name: file.name,
    description: file.description,
    type: file.type,
    packs: file.packs.map((pack) => ({ path: pack.path, kind: pack.kind })),
    tags: [...file.tags],
    createdWith: {
      method: createdWith.method,
      template: createdWith.template,
      source: createdWith.source,
      workbench: createdWith.workbench
    },
    owner: owner && { name: owner.name, accountKey: owner.accountKey, salt: owner.salt },
    bindings: file.bindings.map(bindingOut),
    relations: file.relations.map((r) => ({
      type: r.type,
      project: r.project,
      name: r.name,
      repo: r.repo
    })),
    appearance: serializeAppearance(file.appearance),
    publish: serializePublish(file.publish)
  }
  return `${JSON.stringify(ordered, null, 2)}\n`
}

/** 新建标记时的关联、外观与推送设置。 */
export function workbenchDefaults(): Pick<WorkbenchFile, 'relations' | 'appearance' | 'publish'> {
  return { relations: [], appearance: {}, publish: { uuidPerComponent: true } }
}
