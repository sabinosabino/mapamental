'use strict';

var STORAGE_KEY = 'bm:poc:state';

var TAB_INDEX_KEY = 'bm:tabs:v1';

var TAB_PREFIX = 'bm:tab:';

var MAX_TABS = 10;

var NS = 'http://www.w3.org/2000/svg';

var GRID = 26;

var FONT_STACK = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

var blocksPanel = document.getElementById('blocksPanel');
var blocksList = document.getElementById('blocksList');
var presentBar = document.getElementById('presentBar');
var presentCount = document.getElementById('presentCount');
var viewport = document.getElementById('viewport');

var world = document.getElementById('world');

var overlay = document.getElementById('overlay');

var connLayer = document.getElementById('connLayer');

var branchBtn = document.getElementById('branchBtn');

var connList = document.getElementById('connList');

var toastEl = document.getElementById('toast');

var infoPanel = document.getElementById('info');

var connPanel = document.getElementById('connPanel');

var toggleInfo = document.getElementById('toggleInfo');

var toggleConn = document.getElementById('toggleConn');

var toggleLines = document.getElementById('toggleLines');

var tabList = document.getElementById('tabList');

var addTabBtn = document.getElementById('addTab');

var tabCounter = document.getElementById('tabCounter');

var colorPopover = document.getElementById('colorPopover');

var colorSwatches = document.getElementById('colorSwatches');

var customColor = document.getElementById('customColor');

var formatBar = document.getElementById('formatBar');

var fmtColors = document.getElementById('fmtColors');

var placementLayer = document.getElementById('placementLayer');

var placementGhost = document.getElementById('placementGhost');

var placementHint = document.getElementById('placementHint');

var connectPreview = document.getElementById('connectPreview');

var connectPreviewPath = document.getElementById('connectPreviewPath');

var connDeleteBtn = document.getElementById('connDeleteBtn');

var dictPopover = document.getElementById('dictPopover');

var dictInput = document.getElementById('dictInput');

var dictSearchBtn = document.getElementById('dictSearch');

var dictStatus = document.getElementById('dictStatus');

var dictResults = document.getElementById('dictResults');

var dictAddBtn = document.getElementById('dictAdd');

var dictNewNoteBtn = document.getElementById('dictNewNote');

var state = { elements: [], connections: [], view: { x: 0, y: 0, zoom: 1 } };

var tabs = [];

var activeTabId = null;

var domById = new Map();

var pendingAnchor = null;

var panning = null;

var saveTimer = null;

var textTimers = new WeakMap();

var suppressSelectionUI = false;

var selectedElementId = null;

var selectedConnectionId = null;

var colorTargetId = null;

var formatBody = null;

var formatRange = null;

var formattingInProgress = false;

var placingBranch = null;

var placementCursor = { x: 0, y: 0 };

var placementGhostPos = { x: 0, y: 0 };

var placementPrefill = null;

var dictTargetId = null;

var dictAnchor = null;

var dictAnchorEl = null;

var dictResultText = '';
var dictResultHtml = '';

var dictRequestId = 0;

var dictController = null;

var connectingSource = null;

var connectHoverId = null;

var connectCursor = { x: 0, y: 0 };

var isEditingText = false;

var linesHidden = false;

var UI_KEY = 'bm:ui:v1';

var zTop = 1;

var PALETTE = ['#ffffff', '#fffbe6', '#eef3ff', '#e8f7ec', '#f3e8ff', '#ffeef2', '#fff1e6', '#eef1f5'];

var TEXT_COLORS = ['#1f2430', '#b42318', '#315cd6', '#1a7f43', '#b54708', '#7a3bb5'];

var REF_COLOR = '#c40000';

var REF_SIZE = '14px';

var importFile = document.getElementById('importFile');
