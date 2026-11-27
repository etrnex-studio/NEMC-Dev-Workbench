/** 项目概览的存储卡片，并入 projects.storage：机器翻译，未经人工复审，不确定准确性。 */
export default {
  title: 'Storage',
  open: 'Open',
  location: 'Path',
  usage: 'Usage',
  default: 'Default',
  custom: 'Custom',
  saves: 'Test saves {size}',
  logs: 'Run logs {size}',
  choose: 'Choose a location for this project…',
  reset: 'Move back to the default location',
  clean: { logs: 'Clear run logs', saves: 'Delete all test saves' },
  confirm: {
    logs: 'Delete the run logs of all test saves of this project.',
    saves:
      'Delete all test saves of this project: their worlds, pack links and run logs are deleted together.'
  },
  cleaned: 'Cleared',
  busy: 'A test of this project is running. Stop it before moving or clearing data.'
}
