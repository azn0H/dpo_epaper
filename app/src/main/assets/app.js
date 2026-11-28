// Výchozí oblíbené zastávky (Karolina, Hlavní nádraží, ÚAN, Elektra, Poruba Vřesinská)
const DEFAULT_QUICK_STOPS = [
  { groupId: 'Z59578', name: 'Karolina', defaultStopId: 'Z59578S2' },
  { groupId: 'Z25392', name: 'Hlavní nádraží', defaultStopId: 'Z25392S1' },
  { groupId: 'Z50154', name: 'ÚAN', defaultStopId: 'Z50154S2' },
  { groupId: 'Z25474', name: 'Elektra', defaultStopId: 'Z25474S1' },
  { groupId: 'Z50241', name: 'Poruba, Vřesinská', defaultStopId: 'Z50241S1' },
];

const STORAGE_KEY = 'dpo_epaper_selected_stop_v1';
const ADDRESS_STORAGE_KEY = 'dpo_epaper_user_address_v1';
const REFRESH_INTERVAL_MS = 10000;

const state = {
  selectedStopId: 'Z59578S2',
  selectedGroup: null,
  lastBoardData: null,
  userAddress: null,
  walkInfo: null,
  refreshTimer: null,
  searchTimer: null,
  addressTimer: null,
};

// --- Oficiální SVG ikony stažené přímo z DPO e-paperu ---
const DPO_LOGO_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1628 800" fill="none" aria-label="DPO">
<rect width="800" height="800" fill="#353535"></rect>
<path fill-rule="evenodd" clip-rule="evenodd" d="M287.351 221.421H233.568V295.957H287.351V221.421ZM233.566 399.431C233.566 426.907 211.351 449.122 183.875 449.122C156.399 449.122 134.184 426.907 134.184 399.431C134.184 371.955 156.399 349.74 183.875 349.74C211.351 349.74 233.566 372.247 233.566 399.431ZM287.641 399.431C287.641 342.141 241.166 295.957 184.168 295.957C127.169 295.957 80.4014 342.433 80.4014 399.431C80.4014 456.722 126.877 502.905 183.875 502.905C240.874 502.905 287.641 456.722 287.641 399.431ZM448.987 399.431C448.987 426.907 426.772 449.122 399.296 449.122C371.82 449.122 349.605 426.907 349.605 399.431C349.605 371.955 371.82 349.74 399.296 349.74C426.772 349.74 448.987 372.247 448.987 399.431ZM503.062 399.431C503.062 342.141 456.587 295.957 399.588 295.957C342.59 295.957 295.822 342.433 295.822 399.431C295.822 456.722 342.298 502.905 399.296 502.905C456.294 502.905 503.062 456.722 503.062 399.431ZM614.725 449.122C642.201 449.122 664.415 426.907 664.415 399.431C664.415 372.247 642.201 349.74 614.725 349.74C587.248 349.74 565.034 371.955 565.034 399.431C565.034 426.907 587.248 449.122 614.725 449.122ZM615.017 295.957C672.015 295.957 718.491 342.141 718.491 399.431C718.491 456.722 672.015 502.905 615.017 502.905C558.018 502.905 511.543 456.722 511.543 399.431C511.543 342.433 558.018 295.957 615.017 295.957ZM295.822 503.196H349.605V577.732H295.822V503.196Z" fill="#eaeaea"></path>
<rect x="827.587" width="800" height="800" fill="#353535"></rect>
<path d="M905.172 317.153H936.987C966.895 317.153 984.411 299.477 984.411 275.673V275.438C984.411 251.634 967.133 234.665 937.464 234.665H905.172V317.153ZM937.702 254.815C951.643 254.815 960.818 262.593 960.818 275.791V276.027C960.818 289.343 951.643 296.885 937.702 296.885H928.289V254.815H937.702Z" fill="#eaeaea"></path>
<path d="M1038.46 318.803C1064.2 318.803 1083.5 299.595 1083.5 275.909V275.673C1083.5 251.987 1064.44 233.015 1038.7 233.015C1012.96 233.015 993.661 252.223 993.661 275.909V276.145C993.661 299.831 1012.73 318.803 1038.46 318.803ZM1038.7 298.181C1025.95 298.181 1017.25 287.811 1017.25 275.909V275.673C1017.25 263.771 1025.71 253.637 1038.46 253.637C1051.21 253.637 1059.79 263.889 1059.79 275.909V276.145C1059.79 288.047 1051.33 298.181 1038.7 298.181Z" fill="#eaeaea"></path>
<path d="M1095.43 317.153H1118.54V293.585H1130.1C1150.71 293.585 1165.85 283.333 1165.85 263.771V263.536C1165.85 245.388 1152.26 234.665 1131.29 234.665H1095.43V317.153ZM1118.54 275.673V253.873H1129.5C1137.73 253.873 1142.85 257.526 1142.85 264.596V264.832C1142.85 271.313 1137.73 275.673 1129.62 275.673H1118.54Z" fill="#eaeaea"></path>
<path d="M1175.6 317.153H1198.72V292.171H1208.96L1225.77 317.153H1252.34L1232.44 288.4C1242.8 284.04 1249.6 275.673 1249.6 262.947V262.711C1249.6 254.58 1247.09 248.334 1242.21 243.503C1236.61 237.964 1227.79 234.665 1215.04 234.665H1175.6V317.153ZM1198.72 274.259V254.344H1213.97C1221.59 254.344 1226.48 257.644 1226.48 264.243V264.478C1226.48 270.488 1221.83 274.259 1214.09 274.259H1198.72Z" fill="#eaeaea"></path>
<path d="M1253.18 317.153H1277.37L1283.32 302.305H1315.62L1321.57 317.153H1346.36L1310.85 234.076H1288.57L1253.18 317.153ZM1290.12 284.511L1299.53 261.179L1308.82 284.511H1290.12Z" fill="#eaeaea"></path>
<path d="M1369.75 317.742H1391.2L1425.04 234.665H1399.78L1380.71 286.868L1361.77 234.665H1336.03L1369.75 317.742Z" fill="#eaeaea"></path>
<path d="M1433.11 317.153H1455.99V271.902L1491.74 317.153H1511.88V234.665H1489V278.266L1454.68 234.665H1433.11V317.153Z" fill="#eaeaea"></path>
<path d="M1527.26 317.153H1550.38V234.665H1527.26V317.153ZM1529.89 229.008H1546.69L1564.32 216.399L1542.76 209.918L1529.89 229.008Z" fill="#eaeaea"></path>
<path d="M905.172 440.734H928.289V417.166H939.847C960.461 417.166 975.593 406.914 975.593 387.352V387.116C975.593 368.969 962.01 358.245 941.038 358.245H905.172V440.734ZM928.289 399.254V377.453H939.251C947.473 377.453 952.596 381.106 952.596 388.177V388.413C952.596 394.894 947.473 399.254 939.37 399.254H928.289Z" fill="#eaeaea"></path>
<path d="M1027.41 442.384C1053.15 442.384 1072.45 423.176 1072.45 399.49V399.254C1072.45 375.568 1053.38 356.596 1027.65 356.596C1001.91 356.596 982.606 375.804 982.606 399.49V399.725C982.606 423.411 1001.67 442.384 1027.41 442.384ZM1027.65 421.761C1014.9 421.761 1006.2 411.391 1006.2 399.49V399.254C1006.2 387.352 1014.66 377.218 1027.41 377.218C1040.16 377.218 1048.74 387.47 1048.74 399.49V399.725C1048.74 411.627 1040.28 421.761 1027.65 421.761Z" fill="#eaeaea"></path>
<path d="M1084.37 440.734H1116.19C1146.09 440.734 1163.61 423.058 1163.61 399.254V399.018C1163.61 375.214 1146.33 358.245 1116.66 358.245H1084.37V440.734ZM1116.9 378.396C1130.84 378.396 1140.02 386.174 1140.02 399.372V399.607C1140.02 412.923 1130.84 420.465 1116.9 420.465H1107.49V378.396H1116.9Z" fill="#eaeaea"></path>
<path d="M1175.6 440.734H1198.48V395.483L1234.23 440.734H1254.36V358.245H1231.48V401.846L1197.17 358.245H1175.6V440.734Z" fill="#eaeaea"></path>
<path d="M1269.75 440.734H1292.87V358.245H1269.75V440.734Z" fill="#eaeaea"></path>
<path d="M1308.14 440.734H1331.25V419.287L1339.71 410.095L1360.81 440.734H1388.45L1355.8 393.598L1387.38 358.245H1359.97L1331.25 391.712V358.245H1308.14V440.734Z" fill="#eaeaea"></path>
<path d="M947.234 565.964C972.972 565.964 992.275 546.756 992.275 523.07V522.835C992.275 499.149 973.21 480.176 947.473 480.176C921.735 480.176 902.432 499.384 902.432 523.07V523.306C902.432 546.992 921.497 565.964 947.234 565.964ZM947.473 545.342C934.723 545.342 926.025 534.972 926.025 523.07V522.835C926.025 510.933 934.485 500.798 947.234 500.798C959.984 500.798 968.563 511.05 968.563 523.07V523.306C968.563 535.208 960.103 545.342 947.473 545.342Z" fill="#eaeaea"></path>
<path d="M1036.38 565.729C1056.64 565.729 1070.1 555.712 1070.1 538.861V538.625C1070.1 523.188 1058.19 517.06 1039.12 512.936C1027.45 510.343 1024.59 508.694 1024.59 504.923V504.687C1024.59 501.623 1027.33 499.384 1032.93 499.384C1040.32 499.384 1048.66 502.095 1056.28 507.515L1067.84 491.371C1058.78 484.183 1047.7 480.412 1033.52 480.412C1013.51 480.412 1001.23 491.489 1001.23 506.808V507.044C1001.23 523.895 1014.94 528.844 1032.69 532.851C1044.13 535.561 1046.87 537.329 1046.87 540.864V541.1C1046.87 544.635 1043.53 546.756 1037.22 546.756C1027.57 546.756 1018.51 543.339 1010.17 536.858L997.3 552.059C1007.67 561.133 1021.61 565.729 1036.38 565.729Z" fill="#eaeaea"></path>
<path d="M1099.39 564.314H1122.51V501.859H1147.53V481.826H1074.49V501.859H1099.39V564.314Z" fill="#eaeaea"></path>
<path d="M1157.68 564.314H1180.8V539.332H1191.04L1207.85 564.314H1234.42L1214.52 535.561C1224.88 531.201 1231.68 522.835 1231.68 510.108V509.872C1231.68 501.741 1229.17 495.495 1224.29 490.664C1218.69 485.126 1209.87 481.826 1197.12 481.826H1157.68V564.314ZM1180.8 521.42V501.505H1196.05C1203.67 501.505 1208.56 504.805 1208.56 511.404V511.64C1208.56 517.65 1203.91 521.42 1196.17 521.42H1180.8Z" fill="#eaeaea"></path>
<path d="M1235.26 564.314H1259.45L1265.4 549.466H1297.7L1303.65 564.314H1328.44L1292.93 481.237H1270.65L1235.26 564.314ZM1272.2 531.673L1281.61 508.34L1290.9 531.673H1272.2Z" fill="#eaeaea"></path>
<path d="M1349.16 564.904H1370.61L1404.45 481.826H1379.19L1360.13 534.029L1341.18 481.826H1315.44L1349.16 564.904Z" fill="#eaeaea"></path>
<path d="M1392.77 564.314H1416.96L1422.92 549.466H1455.21L1461.17 564.314H1485.95L1450.44 481.237H1428.16L1392.77 564.314ZM1429.71 531.673L1439.12 508.34L1448.42 531.673H1429.71Z" fill="#eaeaea"></path>
</svg>`;

const HEADER_ICONS = {
  wifi: `<svg xmlns="http://www.w3.org/2000/svg" fill-rule="evenodd" viewBox="8279 1033 677 678"><path fill="#E4E4E4" d="M8541 1129l-30 0 -15 61 -19 -61 -20 0 -19 61 -15 -61 -30 0 32 116 23 0 19 -57 19 57 23 0 32 -116zm76 403c-24,0 -43,19 -43,43 0,24 19,43 43,43 24,0 43,-19 43,-43 0,-24 -19,-43 -43,-43zm-55 -16c-10,8 -24,7 -32,-3 -8,-10 -7,-24 3,-32 12,-10 25,-17 40,-22 14,-5 29,-8 45,-8 15,0 30,3 45,8 14,5 28,13 40,22 10,8 11,23 3,32 -8,10 -23,11 -32,3 -8,-6 -17,-11 -26,-14 -9,-3 -19,-5 -29,-5 -10,0 -20,2 -29,5 -9,3 -18,8 -26,14zm-57 -57c-9,9 -24,8 -33,-1 -9,-9 -8,-24 1,-33 20,-18 42,-32 67,-42 24,-10 51,-15 77,-15 27,0 53,5 77,15 24,10 47,24 67,42 9,9 10,23 1,33 -9,9 -23,10 -33,1 -15,-14 -33,-25 -52,-33 -19,-8 -40,-11 -60,-11 -21,0 -41,4 -60,11 -19,7 -37,19 -52,33zm-56 -58c-9,9 -24,9 -33,-1 -9,-9 -9,-24 1,-33 27,-26 58,-46 92,-60 34,-14 71,-21 108,-21 37,0 74,7 108,21 34,14 65,34 92,60 9,9 9,23 1,33 -9,9 -23,9 -33,1 -23,-22 -49,-39 -77,-50 -28,-11 -59,-18 -91,-18 -31,0 -62,6 -91,18 -28,12 -55,28 -77,50zm141 -156l0 -116 -29 0 0 116 29 0zm81 -36l0 -25 -53 0 0 25 53 0zm107 -55l0 -25 -79 0 0 116 29 0 0 -45 43 0 0 -25 -43 0 0 -20 50 0zm56 90l0 -116 -29 0 0 116 29 0z"/></svg>`,
  camera: `<svg xmlns="http://www.w3.org/2000/svg" fill-rule="evenodd" viewBox="9210 1033 677 678"><path fill="#E4E4E4" d="M9302 1218l98 59 0 118 -98 59 0 -236zm169 0l277 0c25,0 46,21 46,46l0 143c0,25 -21,46 -46,46l-122 0 41 57 96 0 0 46 -120 0 -74 -103 -99 0c-25,0 -46,-21 -46,-46l0 -143c0,-25 21,-46 46,-46z"/></svg>`,
  noSmoking: `<svg xmlns="http://www.w3.org/2000/svg" fill-rule="evenodd" viewBox="10141 1033 678 678"><path fill="#E4E4E4" d="M10576 1395l-27 0 -92 92 120 0 0 -92zm-228 -269l0 0 -17 0c-29,0 -52,11 -69,27 -19,18 -29,44 -29,69l0 31 19 0 0 -31c0,-20 8,-41 23,-55 13,-13 32,-22 55,-22l34 0 0 -19 -17 0zm81 0c3,6 4,14 4,21 0,7 -2,14 -5,20 -3,6 -8,11 -15,14 -6,3 -13,4 -22,4l-49 0c-27,0 -44,4 -55,13 -12,10 -15,25 -15,49l0 6 19 0 0 -6c0,-18 2,-29 9,-35 7,-6 20,-8 43,-8l49 0c11,0 21,-2 29,-6 11,-5 19,-13 24,-22 5,-9 8,-19 8,-30 0,-5 -1,-11 -2,-16 0,0 0,-2 -1,-5l-20 0zm-196 462l100 -100 -23 0 0 -92 115 0 31 -31 -146 0 0 -92 238 0 146 -146 31 31 -115 115 0 0 -92 92 0 0 -31 31 0 0 -92 92 0 0 -131 131 -31 -31zm386 -106c49,-25 76,-3 97,-3l10 0 0 -74 -10 0c-21,0 -48,22 -97,-3 -9,-5 -17,-6 -24,-6l0 46 0 0 0 46c7,0 15,-1 24,-6zm-367 -68l0 20 28 0 0 17 -28 0 0 18 38 0 0 18 -37 0 -10 0 -10 0 0 -92c19,0 38,0 58,0l0 18 -38 0zm-19 -142l0 92 19 0 0 -92 -19 0zm38 0l0 92 19 0 0 -92 -19 0zm454 0l-54 0 -92 92 147 0 0 -92z"/></svg>`,
  requestStop: `<svg xmlns="http://www.w3.org/2000/svg" fill-rule="evenodd" viewBox="7347 1033 678 678"><path fill="#E4E4E4" d="M7610 1210l-124 0c-26,0 -47,21 -47,47l0 268c0,24 18,43 41,46l0 38c0,5 4,9 9,9l35 0c5,0 9,-4 9,-9l0 -38 105 0 0 38c0,5 4,9 9,9l35 0c5,0 9,-4 9,-9l0 -38c23,-3 40,-23 40,-46l0 -46 -71 -71 -169 17c-5,1 -10,-4 -10,-9l0 -159c0,-3 3,-6 6,-6l3 0 0 0 115 0c-4,-14 -2,-29 6,-41zm80 290c0,17 -14,31 -31,31 -17,0 -31,-14 -31,-31 0,-17 14,-31 31,-31 17,0 31,14 31,31zm-179 31c17,0 31,-14 31,-31 0,-17 -14,-31 -31,-31 -17,0 -31,14 -31,31 0,17 14,31 31,31z"/><path fill="#E4E4E4" d="M8025 1456l-92 -92 0 -116 0 0 0 -70c0,-12 -9,-21 -21,-21 -12,0 -21,9 -21,21l0 70 0 0 0 15 -42 -42c0,-1 -1,-1 -1,-2l-87 -87c-8,-8 -21,-8 -30,0l0 0c-8,8 -8,21 0,30l83 83 -16 16 -97 -97c-8,-8 -21,-8 -30,0l0 0c-8,8 -8,21 0,30l97 97 -16 16 -83 -83c-8,-8 -21,-8 -30,0l0 0c-8,8 -8,21 0,30l83 83 -16 16 -45 -45c-8,-8 -21,-8 -30,0l0 0c-8,8 -8,21 0,30l45 45 0 0 95 95 49 0 143 143 62 0 0 -162z"/></svg>`,
};

const MODE_LABELS = {
  TRAM: 'TRAM',
  BUS: 'BUS',
  TROLLEYBUS: 'TROL',
  TROLL: 'TROL',
  RAIL: 'VLAK',
  FERRY: 'LOĎ',
};

function getModeIconSvg(mode) {
  const m = String(mode || '').toUpperCase();
  if (m === 'TRAM') {
    return `<svg class="mhd-icon" xmlns="http://www.w3.org/2000/svg" style="overflow:visible" fill-rule="evenodd" viewBox="1161 3107 339 339"><path fill="currentColor" d="M1398 3107l-26 0 33 -45c8,-10 1,-26 -12,-26l-124 0c-13,0 -21,15 -12,26l34 45 -25 0c-22,0 -40,17 -41,38l-14 218c-2,24 17,44 41,44l8 0 -16 28c-3,5 1,11 6,11l27 0c3,0 5,-1 6,-4l20 -35 55 0 20 35c1,2 4,4 6,4l27 0c6,0 9,-6 6,-11l-16 -28 8 0c24,0 43,-20 41,-44l-13 -218c-1,-22 -19,-39 -41,-39zm-28 -44l-32 44 -12 0 -34 -44 78 0zm-104 78c-4,0 -7,3 -7,7l-8 117c0,4 2,7 6,8l74 14c1,0 2,0 3,0l74 -14c4,-1 6,-4 6,-8l-8 -117c0,-4 -3,-7 -7,-7l-132 0zm127 232c14,0 26,-11 26,-25 0,-14 -11,-25 -26,-25 -14,0 -26,11 -26,25 0,14 11,25 26,25zm-98 -25c0,14 -11,25 -26,25 -14,0 -26,-11 -26,-25 0,-14 11,-25 26,-25 14,0 26,11 26,25z"/></svg>`;
  }
  if (m === 'TROLLEYBUS' || m === 'TROLL') {
    return `<svg class="mhd-icon" xmlns="http://www.w3.org/2000/svg" style="overflow:visible" fill-rule="evenodd" viewBox="1162.5 4190 339 339"><path fill="currentColor" d="M1312 4130c3,-6 9,-10 15,-10 12,0 20,12 15,23l-20 47 22 0 26 -60c3,-6 9,-10 15,-10 12,0 20,12 15,23l-20 47 33 0c21,0 39,17 39,39l0 223c0,20 -15,36 -33,38l0 32c0,4 -3,7 -7,7l-29 0c-4,0 -7,-3 -7,-7l0 -31 -87 0 0 31c0,4 -3,7 -7,7l-29 0c-4,0 -7,-3 -7,-7l0 -32c-19,-2 -34,-19 -34,-38l0 -223c0,-21 17,-39 39,-39l37 0 26 -60zm43 94c0,0 0,0 0,0 0,0 0,0 0,0l56 0 0 0 2 0c3,0 5,2 5,5 0,1 0,2 0,3l0 114c0,4 -3,7 -7,7l-160 16c-4,0 -8,-3 -8,-7l0 -60 0 -70 0 -2c0,-3 2,-5 5,-5l2 0 0 0 46 0 0 0 0 0 58 0zm38 232c14,0 25,-11 25,-25 0,-14 -11,-25 -25,-25 -14,0 -25,11 -25,25 0,14 11,25 25,25zm-98 -25c0,14 -11,25 -25,25 -14,0 -25,-11 -25,-25 0,-14 11,-25 25,-25 14,0 25,11 25,25z"/></svg>`;
  }
  return `<svg class="mhd-icon" xmlns="http://www.w3.org/2000/svg" fill-rule="evenodd" viewBox="1161.5 5274 339 339"><path fill="currentColor" d="M1414 5274l-164 0c-21,0 -39,17 -39,39l0 223c0,20 15,36 34,38l0 32c0,4 3,7 7,7l29 0c4,0 7,-3 7,-7l0 -31 87 0 0 31c0,4 3,7 7,7l29 0c4,0 7,-3 7,-7l0 -32c19,-3 33,-19 33,-38l0 -223c0,-21 -17,-39 -39,-39zm5 241c0,14 -11,25 -25,25 -14,0 -25,-11 -25,-25 0,-14 11,-25 25,-25 14,0 25,11 25,25zm-149 25c14,0 25,-11 25,-25 0,-14 -11,-25 -25,-25 -14,0 -25,11 -25,25 0,14 11,25 25,25zm-25 -228l0 132c0,4 4,8 8,7l160 -16c4,0 7,-4 7,-7l0 -114c0,-1 0,-2 0,-3 0,-3 -2,-5 -5,-5l-2 0 0 0 -160 0 0 0 -2 0c-3,0 -5,2 -5,5z"/></svg>`;
}

const WHEELCHAIR_SVG = `<svg class="mhd-icon" xmlns="http://www.w3.org/2000/svg" fill-rule="evenodd" viewBox="1530 3107 339 339" aria-label="Bezbariérové vozidlo"><path fill="currentColor" d="M1668 3414c21,0 41,-9 55,-23 10,-10 17,-22 20,-35l17 41c-4,6 -9,12 -14,17 -20,20 -47,32 -78,32 -30,0 -58,-12 -78,-32 -20,-20 -32,-47 -32,-78 0,-30 12,-58 32,-78 8,-8 17,-15 27,-20l3 36c-3,2 -5,4 -8,7 -14,14 -23,33 -23,55 0,21 9,41 23,55 14,14 33,23 55,23zm-11 -307c16,0 30,13 30,30 0,16 -13,29 -30,29 -16,0 -29,-13 -29,-29 0,-16 13,-30 29,-30zm182 288l-54 19 -40 -100 -104 0 -10 -129 53 0 3 34 73 0 0 32 -70 0 3 32 75 0 37 92 25 -9 11 30z"/></svg>`;

const AC_SVG = `<svg class="mhd-icon" xmlns="http://www.w3.org/2000/svg" fill-rule="nonzero" viewBox="1858 3107 365 339" aria-label="Klimatizované vozidlo"><polygon fill="currentColor" points="2024,3446 2024,3404 1997,3426 1977,3402 2024,3364 2024,3304 1972,3334 1963,3393 1932,3389 1937,3354 1901,3375 1886,3347 1921,3327 1889,3314 1900,3284 1956,3306 2008,3276 1956,3246 1900,3268 1889,3239 1921,3226 1886,3205 1901,3178 1937,3198 1932,3164 1963,3159 1972,3219 2024,3249 2024,3189 1977,3151 1997,3126 2024,3148 2024,3107 2056,3107 2056,3148 2083,3126 2103,3151 2056,3189 2056,3249 2108,3219 2117,3159 2148,3164 2143,3198 2179,3178 2195,3205 2159,3226 2191,3239 2180,3268 2124,3246 2072,3276 2124,3306 2180,3284 2191,3314 2159,3327 2195,3347 2179,3375 2143,3354 2148,3389 2117,3393 2108,3334 2056,3304 2056,3364 2103,3402 2083,3426 2056,3404 2056,3446"/></svg>`;

const NOW_STARS_SVG = `<svg class="now-stars" xmlns="http://www.w3.org/2000/svg" fill-rule="evenodd" viewBox="11633 3089 700 301"><path fill="#353535" d="M11667 3349l74 -92 -108 -31 20 -61 106 43 -7 -119 67 0 -7 121 104 -42 20 62 -110 30 71 91 -54 39 -62 -100 -62 96 -54 -37zm397 0l74 -92 -108 -31 20 -61 106 43 -7 -119 67 0 -7 121 104 -42 20 62 -110 30 71 91 -54 39 -62 -100 -62 96 -54 -37z"/></svg>`;

function getOccupancySvg(level) {
  const dark = '#353535';
  const muted = '#979797';
  const c1 = level >= 1 ? dark : muted;
  const c2 = level >= 2 ? dark : muted;
  const c3 = level >= 3 ? dark : muted;

  return `
  <svg class="occupancy-svg" xmlns="http://www.w3.org/2000/svg" fill-rule="evenodd" viewBox="2463 3006 678 440" aria-label="Obsazenost úroveň ${level}">
    <path fill="${c1}" d="M2525 3247l284 0c34,0 62,28 62,62l0 136 -408 0 0 -136c0,-34 28,-62 62,-62zm142 -241c51,0 92,41 92,92 0,51 -41,92 -92,92 -51,0 -92,-41 -92,-92 0,-51 41,-92 92,-92z"/>
    <path fill="${c2}" d="M2899 3251l61 0c31,0 56,25 56,56l0 138 -100 0 0 -136c0,-21 -6,-42 -17,-58zm-66 -216c46,0 83,37 83,83 0,46 -37,83 -83,83 -21,0 -40,-8 -55,-21 17,-23 26,-51 26,-81 0,-19 -4,-37 -11,-54 12,-6 25,-10 40,-10z"/>
    <path fill="${c3}" d="M3045 3253l46 0c27,0 50,22 50,50l0 143 -79 0 0 -138c0,-20 -6,-39 -16,-55zm-68 -192c41,0 74,33 74,74 0,41 -33,74 -74,74 -16,0 -30,-5 -42,-13 16,-21 25,-48 25,-76 0,-18 -4,-36 -11,-52 9,-4 18,-5 28,-5z"/>
  </svg>`;
}

// --- Pomocné funkce ---
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function formatDistance(meters) {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

function updateWalkSummary() {
  const infoEl = document.getElementById('walkInfo');
  const clearBtn = document.getElementById('clearAddressBtn');
  const stopGeo = state.lastBoardData?.stop?.geoPosition || state.selectedGroup;

  if (!state.userAddress) {
    state.walkInfo = null;
    clearBtn.classList.add('hidden');
    infoEl.textContent = 'Zadej adresu pro výpočet chůze na zastávku';
    return;
  }

  clearBtn.classList.remove('hidden');
  if (!stopGeo?.lat || !(stopGeo.lon ?? stopGeo.lng)) {
    state.walkInfo = null;
    infoEl.textContent = `Adresa uložena (${state.userAddress.label})`;
    return;
  }

  const straightM = haversineMeters(
    state.userAddress.lat,
    state.userAddress.lon,
    stopGeo.lat,
    stopGeo.lon ?? stopGeo.lng
  );
  // Městský faktor obchůzky 1,3x, rychlost chůze ~4,8 km/h (1,33 m/s)
  const walkMeters = Math.round(straightM * 1.3);
  const walkSeconds = Math.max(30, Math.round(walkMeters / 1.33));
  state.walkInfo = { meters: walkMeters, seconds: walkSeconds };

  const walkMin = Math.ceil(walkSeconds / 60);
  infoEl.textContent = `Chůze na zastávku: ~${walkMin} min (${formatDistance(walkMeters)})`;
}

const CATCH_ICONS = {
  yes: `<svg class="catch-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  tight: `<svg class="catch-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  no: `<svg class="catch-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
};

function getCatchBadgeHtml(dep) {
  if (!state.walkInfo) return '';
  const targetTs = dep.realtimeDeparture || dep.scheduledDeparture;
  if (!targetTs) return '';

  const nowSec = Math.floor(Date.now() / 1000);
  const diffSec = targetTs - nowSec;
  const marginSec = diffSec - state.walkInfo.seconds;

  if (marginSec >= 90) {
    const reserveMin = Math.floor(marginSec / 60);
    return `<span class="catch-badge catch-yes" title="Rezerva ~${reserveMin} min">${CATCH_ICONS.yes}Stihneš (+${reserveMin}m)</span>`;
  }
  if (marginSec >= 0) {
    return `<span class="catch-badge catch-tight" title="Rezerva jen ${marginSec} s">${CATCH_ICONS.tight}Tak tak (+${marginSec}s)</span>`;
  }
  const missMin = Math.ceil(Math.abs(marginSec) / 60);
  return `<span class="catch-badge catch-no" title="Chybí ~${missMin} min">${CATCH_ICONS.no}Nestihneš</span>`;
}

function updateClock() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  document.getElementById('clockDisplay').textContent = `${hh}:${mm}:${ss}`;
  updateCountdowns();
}

const DEPARTED_GRACE_SEC = -30;

function isDepartureExpired(dep, nowSec = Math.floor(Date.now() / 1000)) {
  const targetTs = dep.realtimeDeparture || dep.scheduledDeparture;
  if (!targetTs) return false;
  return targetTs - nowSec < DEPARTED_GRACE_SEC;
}

function updateCountdowns() {
  const departures = state.lastBoardData?.departures;
  if (!Array.isArray(departures)) return;

  const nowSec = Math.floor(Date.now() / 1000);
  const rows = document.querySelectorAll('#departuresList .departure-row');
  rows.forEach((row, idx) => {
    const dep = departures[idx];
    if (!dep) return;
    if (isDepartureExpired(dep, nowSec)) {
      row.classList.add('hidden');
      return;
    }
    const depTime = formatDepartureTime(dep);
    const mainEl = row.querySelector('.minutes-main');
    const exactEl = row.querySelector('.exact-time');
    const catchEl = row.querySelector('.catch-badge-slot');
    if (mainEl) mainEl.innerHTML = depTime.mainHtml;
    if (exactEl) exactEl.textContent = depTime.exactTime;
    if (catchEl) catchEl.innerHTML = getCatchBadgeHtml(dep);
  });
}

function formatDepartureTime(dep) {
  const targetTs = dep.realtimeDeparture || dep.scheduledDeparture;
  if (!targetTs) {
    return { mainHtml: '—', exactTime: '' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const diffSec = targetTs - nowSec;

  const dateObj = new Date(targetTs * 1000);
  const exactTime = `${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')}:${String(dateObj.getSeconds()).padStart(2, '0')}`;

  if (diffSec <= 0) {
    return { mainHtml: NOW_STARS_SVG, exactTime };
  }
  if (diffSec < 60) {
    return {
      mainHtml: `${diffSec}<span class="minutes-unit">s</span>`,
      exactTime,
    };
  }
  const mins = Math.floor(diffSec / 60);
  const secs = String(diffSec % 60).padStart(2, '0');
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return {
      mainHtml: `&gt; ${hrs}<span class="minutes-unit">h</span>`,
      exactTime,
    };
  }
  return {
    mainHtml: `${mins}<span class="minutes-unit">m</span>\u00A0${secs}<span class="minutes-unit">s</span>`,
    exactTime,
  };
}

function extractPlatformNumber(stopId) {
  const match = String(stopId || '').match(/S(\d+)$/i);
  return match ? match[1] : null;
}

function slugifyStopName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function buildStopUrl(groupName, stopId) {
  const slug = slugifyStopName(groupName);
  if (!slug) return '/';
  const platNum = extractPlatformNumber(stopId);
  return platNum ? `/${slug}/platform_${platNum}` : `/${slug}`;
}

function parseStopUrl(pathname) {
  const parts = String(pathname || '')
    .split('/')
    .filter(Boolean);
  if (parts.length === 0) return null;

  const stopSlug = decodeURIComponent(parts[0]).toLowerCase();
  let platformNum = null;
  if (parts[1]) {
    const m = String(parts[1]).match(/^(?:platform_)?(\d+)$/i);
    if (m) platformNum = m[1];
  }
  return { stopSlug, platformNum };
}

// --- Vykreslení ---
function renderQuickStops() {
  const container = document.getElementById('quickStops');
  container.innerHTML = DEFAULT_QUICK_STOPS.map((stop) => {
    const isActive = state.selectedStopId.startsWith(stop.groupId);
    return `<button type="button" class="quick-stop-btn ${isActive ? 'active' : ''}" data-group-id="${escapeHtml(stop.groupId)}" data-stop-id="${escapeHtml(stop.defaultStopId)}">${escapeHtml(stop.name)}</button>`;
  }).join('');

  container.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const stopName = btn.textContent;
      selectStopBySearch(stopName, btn.dataset.stopId);
    });
  });
}

function renderPlatformBar(group) {
  const bar = document.getElementById('platformBar');
  if (!group || !Array.isArray(group.groupItems) || group.groupItems.length <= 1) {
    bar.classList.add('hidden');
    bar.innerHTML = '';
    return;
  }

  bar.classList.remove('hidden');
  const sortedItems = [...group.groupItems].sort((a, b) => {
    const na = Number(extractPlatformNumber(a) || 0);
    const nb = Number(extractPlatformNumber(b) || 0);
    return na - nb;
  });

  const buttonsHtml = sortedItems
    .map((itemId) => {
      const num = extractPlatformNumber(itemId) || itemId;
      const headsigns = group.groupHeadsigns?.[itemId];
      const hint = Array.isArray(headsigns) && headsigns.length > 0
        ? ` → ${headsigns.slice(0, 2).join(', ')}`
        : '';
      const active = itemId === state.selectedStopId ? 'active' : '';
      return `<button type="button" class="platform-btn ${active}" data-stop-id="${escapeHtml(itemId)}">Stanoviště č. ${escapeHtml(num)}${escapeHtml(hint)}</button>`;
    })
    .join('');

  bar.innerHTML = `<span class="platform-bar-label">Stanoviště (${escapeHtml(group.name)}):</span>${buttonsHtml}`;
  bar.querySelectorAll('.platform-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      setActiveStop(btn.dataset.stopId, state.selectedGroup);
    });
  });
}

function renderBoard(boardData) {
  const rawDepartures = Array.isArray(boardData.departures) ? boardData.departures : [];
  const nowSec = Math.floor(Date.now() / 1000);
  const departures = rawDepartures.filter((dep) => !isDepartureExpired(dep, nowSec));

  state.lastBoardData = { ...boardData, departures };
  updateWalkSummary();
  const stop = boardData.stop || {};

  // Logo DPO
  const logoEl = document.getElementById('dpoLogo');
  logoEl.innerHTML = DPO_LOGO_SVG;
  logoEl.classList.toggle('hidden', stop.isDPO === false);

  // Název zastávky a stanoviště
  document.getElementById('stopName').textContent = stop.name || state.selectedGroup?.name || state.selectedStopId;
  const platNum = extractPlatformNumber(stop.id || state.selectedStopId);
  const platformEl = document.getElementById('stopPlatform');
  if (platNum) {
    platformEl.innerHTML = `<span>Stanoviště č. ${escapeHtml(platNum)}</span><span class="stop-platform-en"> / Platform no. ${escapeHtml(platNum)}</span>`;
  } else {
    platformEl.textContent = stop.id || '';
  }

  // Ikony v hlavičce
  const features = stop.features || {};
  const icons = [];
  if (features.wifi !== false) icons.push(HEADER_ICONS.wifi);
  if (features.camera !== false) icons.push(HEADER_ICONS.camera);
  icons.push(HEADER_ICONS.noSmoking);
  if (features.requestStop) icons.push(HEADER_ICONS.requestStop);

  document.getElementById('headerIcons').innerHTML = icons
    .map((svg) => `<span class="header-icon">${svg}</span>`)
    .join('');

  // Dynamické třídy mřížky
  const tableInner = document.getElementById('tableInner');
  const maxRouteLen = Math.min(
    4,
    Math.max(1, ...departures.map((d) => String(d.shortName || '').length))
  );
  tableInner.setAttribute('data-route-len', String(maxRouteLen));
  tableInner.classList.toggle('has-wheelchair', departures.some((d) => d.wheelchairAccessible === 1));
  tableInner.classList.toggle('has-ac', departures.some((d) => d.airCondition === true));

  const listEl = document.getElementById('departuresList');
  if (departures.length === 0) {
    listEl.innerHTML = `<div class="empty-state">Pro toto stanoviště nejsou momentálně žádné odjezdy.</div>`;
    return;
  }

  listEl.innerHTML = departures
    .map((dep, idx) => {
      const modeKey = String(dep.mode || 'BUS').toUpperCase();
      const modeTag = MODE_LABELS[modeKey] || modeKey;
      const modeSvg = getModeIconSvg(modeKey);
      const wheelchairHtml = dep.wheelchairAccessible === 1 ? WHEELCHAIR_SVG : '';
      const acHtml = dep.airCondition === true ? AC_SVG : '';

      const ecvText = dep.vehicleNumber ? String(dep.vehicleNumber) : '—';
      const ecvClass = dep.vehicleNumber ? 'ecv-num' : 'ecv-num ecv-missing';
      const modelHtml = dep.vehicleModel
        ? `<span class="ecv-model" title="${escapeHtml(dep.vehicleModel)}">${escapeHtml(dep.vehicleModel)}</span>`
        : '';

      let occHtml = `<span class="occupancy-na">—</span>`;
      if (dep.occupancyLevel !== null && dep.occupancyLevel !== undefined) {
        const peopleText =
          dep.occupancyInside !== null && dep.occupancyInside !== undefined
            ? `${dep.occupancyInside} lidí`
            : '—';
        const pctText =
          dep.occupancyPercentage !== null && dep.occupancyPercentage !== undefined
            ? `${dep.occupancyPercentage} %`
            : '';
        occHtml = `
          ${getOccupancySvg(dep.occupancyLevel)}
          <div class="occupancy-stats">
            <span class="occupancy-people">${escapeHtml(peopleText)}</span>
            ${pctText ? `<span class="occupancy-pct">${escapeHtml(pctText)}</span>` : ''}
          </div>
        `;
      }

      const depTime = formatDepartureTime(dep);
      const catchHtml = getCatchBadgeHtml(dep);

      let locationHtml = '';
      if (dep.vehicleLastStopName) {
        let distPart = '';
        const stopGeo = stop.geoPosition;
        if (dep.vehicleLat && dep.vehicleLng && stopGeo?.lat && stopGeo?.lon) {
          const distM = haversineMeters(dep.vehicleLat, dep.vehicleLng, stopGeo.lat, stopGeo.lon);
          distPart = ` · ${formatDistance(distM)}`;
        }
        const delayPart =
          typeof dep.vehicleDelay === 'number' && dep.vehicleDelay >= 60
            ? ` (+${Math.round(dep.vehicleDelay / 60)} min)`
            : '';
        locationHtml = `<div class="vehicle-location" title="Poslední hlášená zastávka spoje">Teď: ${escapeHtml(dep.vehicleLastStopName)}${escapeHtml(distPart)}${escapeHtml(delayPart)}</div>`;
      }

      return `
        <div class="departure-row" data-dep-idx="${idx}">
          <div class="mhd-cell">
            <div class="mode-badge" title="Typ linky: ${escapeHtml(modeKey)}">
              ${modeSvg}
              <span class="mode-type-tag">${escapeHtml(modeTag)}</span>
            </div>
            ${wheelchairHtml}
            ${acHtml}
          </div>
          <div class="route-num">${escapeHtml(dep.shortName || '')}</div>
          <div class="ecv-cell">
            <span class="${ecvClass}">${escapeHtml(ecvText)}</span>
            ${modelHtml}
          </div>
          <div class="headsign-cell">
            <div class="headsign" title="${escapeHtml(dep.headsign || '')}">${escapeHtml(dep.headsign || '')}</div>
            ${locationHtml}
          </div>
          <div class="occupancy-cell">${occHtml}</div>
          <div class="minutes-cell">
            <div class="minutes-main">${depTime.mainHtml}</div>
            ${depTime.exactTime ? `<div class="exact-time">${escapeHtml(depTime.exactTime)}</div>` : ''}
            <div class="catch-badge-slot">${catchHtml}</div>
          </div>
        </div>
      `;
    })
    .join('');

  if (window.AndroidBridge) {
    listEl.querySelectorAll('.departure-row').forEach((rowEl) => {
      rowEl.style.cursor = 'pointer';
      rowEl.addEventListener('click', () => {
        const dep = departures[Number(rowEl.dataset.depIdx)];
        if (!dep) return;
        const targetTs = dep.realtimeDeparture || dep.scheduledDeparture || 0;
        const walkSec = state.walkInfo?.seconds || 300;
        const msg = window.AndroidBridge.scheduleAlert(
          stop.name || state.selectedStopId,
          String(dep.shortName || ''),
          dep.vehicleNumber ? String(dep.vehicleNumber) : '',
          String(dep.headsign || ''),
          Number(targetTs),
          Number(walkSec)
        );
        if (msg) {
          document.getElementById('syncStatus').textContent = msg;
        }
      });
    });
  }

  // Omezení provozu
  const restrictionsEl = document.getElementById('restrictionsSection');
  const restrictions = Array.isArray(boardData.restrictions) ? boardData.restrictions : [];
  if (restrictions.length > 0) {
    restrictionsEl.classList.remove('hidden');
    restrictionsEl.innerHTML = restrictions
      .map((r) => `<div><strong>${escapeHtml(r.title || 'Upozornění')}:</strong> ${escapeHtml(r.description || r.text || '')}</div>`)
      .join('');
  } else {
    restrictionsEl.classList.add('hidden');
    restrictionsEl.innerHTML = '';
  }
}

// --- API komunikace ---
async function fetchBoard() {
  const statusEl = document.getElementById('syncStatus');
  statusEl.textContent = 'Aktualizuji…';
  try {
    const res = await fetch(`/api/board?stopId=${encodeURIComponent(state.selectedStopId)}&locale=cs`);
    const json = await res.json();
    if (!res.ok || json.status !== 'ok') {
      throw new Error(json.err_msg || 'Chyba načítání');
    }
    renderBoard(json.data);
    const now = new Date();
    statusEl.textContent = `Aktualizováno ${now.toLocaleTimeString('cs-CZ')}`;
  } catch (err) {
    statusEl.textContent = `Chyba: ${err.message}`;
  }
}

async function searchStops(term) {
  const res = await fetch(`/api/place?name=${encodeURIComponent(term)}`);
  const json = await res.json();
  return json?.data?.stops || [];
}

async function selectStopBySearch(name, preferredStopId = null, preferredPlatformNum = null, updateHistory = true) {
  try {
    const stops = await searchStops(name);
    const targetSlug = slugifyStopName(name);
    const match =
      stops.find((s) => (preferredStopId ? s.groupItems?.includes(preferredStopId) : false)) ||
      stops.find((s) => slugifyStopName(s.name) === targetSlug) ||
      stops[0];

    if (match) {
      let targetStopId = preferredStopId;
      if (!targetStopId && preferredPlatformNum && Array.isArray(match.groupItems)) {
        targetStopId = match.groupItems.find(
          (id) => extractPlatformNumber(id) === String(preferredPlatformNum)
        );
      }
      targetStopId = targetStopId || match.groupItems?.[0] || match.id;
      setActiveStop(targetStopId, match, updateHistory);
    } else if (preferredStopId) {
      setActiveStop(preferredStopId, null, updateHistory);
    }
  } catch {
    if (preferredStopId) {
      setActiveStop(preferredStopId, null, updateHistory);
    }
  }
}

function setActiveStop(stopId, group = null, updateHistory = true) {
  state.selectedStopId = stopId;
  state.selectedGroup = group;
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ stopId, group })
  );

  if (updateHistory && group?.name) {
    const nextUrl = buildStopUrl(group.name, stopId);
    if (window.location.pathname !== nextUrl) {
      window.history.pushState({ stopId, group }, '', nextUrl);
    }
  }

  renderQuickStops();
  renderPlatformBar(group);
  fetchBoard();
}

// --- Vyhledávání zastávek ---
function initSearch() {
  const input = document.getElementById('stopSearchInput');
  const resultsEl = document.getElementById('searchResults');

  input.addEventListener('input', () => {
    const term = input.value.trim();
    clearTimeout(state.searchTimer);
    if (term.length < 2) {
      resultsEl.classList.add('hidden');
      resultsEl.innerHTML = '';
      return;
    }

    state.searchTimer = setTimeout(async () => {
      try {
        const stops = await searchStops(term);
        if (stops.length === 0) {
          resultsEl.innerHTML = `<div class="search-result-item">Žádná zastávka nenalezena</div>`;
          resultsEl.classList.remove('hidden');
          return;
        }
        resultsEl.innerHTML = stops
          .map((stop, idx) => {
            const routes = Array.isArray(stop.routes) ? stop.routes.join(', ') : '';
            return `
              <button type="button" class="search-result-item" data-idx="${idx}">
                <span>${escapeHtml(stop.name)}</span>
                <span class="search-result-routes">${escapeHtml(routes)}</span>
              </button>
            `;
          })
          .join('');
        resultsEl.classList.remove('hidden');

        resultsEl.querySelectorAll('button[data-idx]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const chosen = stops[Number(btn.dataset.idx)];
            const firstPlatform = chosen.groupItems?.[0] || chosen.id;
            input.value = chosen.name;
            resultsEl.classList.add('hidden');
            setActiveStop(firstPlatform, chosen);
          });
        });
      } catch {
        resultsEl.classList.add('hidden');
      }
    }, 250);
  });

  input.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const term = input.value.trim();
      if (term.length < 2) return;
      resultsEl.classList.add('hidden');
      await selectStopBySearch(term);
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-wrap')) {
      resultsEl.classList.add('hidden');
    }
  });
}

// --- Vyhledávání adresy uživatele ---
function initAddressSearch() {
  const input = document.getElementById('addressInput');
  const resultsEl = document.getElementById('addressResults');
  const clearBtn = document.getElementById('clearAddressBtn');
  const locateBtn = document.getElementById('locateBtn');

  try {
    const savedAddr = JSON.parse(localStorage.getItem(ADDRESS_STORAGE_KEY) || 'null');
    if (savedAddr?.lat && savedAddr?.lon) {
      state.userAddress = savedAddr;
      input.value = savedAddr.label || '';
    }
  } catch {
    state.userAddress = null;
  }

  function applyAddress(addr) {
    state.userAddress = addr;
    localStorage.setItem(ADDRESS_STORAGE_KEY, JSON.stringify(addr));
    input.value = addr.label;
    resultsEl.classList.add('hidden');
    updateWalkSummary();
    updateCountdowns();
  }

  clearBtn.addEventListener('click', () => {
    state.userAddress = null;
    localStorage.removeItem(ADDRESS_STORAGE_KEY);
    input.value = '';
    resultsEl.classList.add('hidden');
    updateWalkSummary();
    updateCountdowns();
  });

  if (locateBtn) {
    locateBtn.addEventListener('click', () => {
      const walkEl = document.getElementById('walkInfo');
      walkEl.textContent = 'Zjišťuji aktuální polohu…';

      if (window.AndroidBridge?.getCurrentLocationJson) {
        try {
          const res = JSON.parse(window.AndroidBridge.getCurrentLocationJson());
          if (res.ok && res.lat && res.lon) {
            applyAddress({
              label: 'Moje aktuální poloha (GPS)',
              lat: Number(res.lat),
              lon: Number(res.lon),
            });
            return;
          }
          if (res.error && !navigator.geolocation) {
            walkEl.textContent = res.error;
            return;
          }
        } catch {
          // fallback to navigator.geolocation
        }
      }

      if (!navigator.geolocation) {
        walkEl.textContent = 'Prohlížeč nepodporuje zjištění polohy.';
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          applyAddress({
            label: 'Moje aktuální poloha (GPS)',
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          });
        },
        (err) => {
          walkEl.textContent = `Polohu se nepodařilo zjistit (${err.message || 'povolte GPS'}).`;
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  async function runGeocode(term) {
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(term)}`);
    const json = await res.json();
    return Array.isArray(json.results) ? json.results : [];
  }

  input.addEventListener('input', () => {
    const term = input.value.trim();
    clearTimeout(state.addressTimer);
    if (term.length < 3) {
      resultsEl.classList.add('hidden');
      resultsEl.innerHTML = '';
      return;
    }

    state.addressTimer = setTimeout(async () => {
      try {
        const items = await runGeocode(term);
        if (items.length === 0) {
          resultsEl.innerHTML = `<div class="search-result-item">Adresa nenalezena</div>`;
          resultsEl.classList.remove('hidden');
          return;
        }
        resultsEl.innerHTML = items
          .map(
            (item, idx) =>
              `<button type="button" class="search-result-item" data-addr-idx="${idx}"><span>${escapeHtml(item.displayName)}</span></button>`
          )
          .join('');
        resultsEl.classList.remove('hidden');

        resultsEl.querySelectorAll('button[data-addr-idx]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const chosen = items[Number(btn.dataset.addrIdx)];
            applyAddress({
              label: chosen.displayName.split(',').slice(0, 3).join(','),
              lat: chosen.lat,
              lon: chosen.lon,
            });
          });
        });
      } catch {
        resultsEl.classList.add('hidden');
      }
    }, 350);
  });

  input.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const term = input.value.trim();
      if (term.length < 3) return;
      try {
        const items = await runGeocode(term);
        if (items.length > 0) {
          const chosen = items[0];
          applyAddress({
            label: chosen.displayName.split(',').slice(0, 3).join(','),
            lat: chosen.lat,
            lon: chosen.lon,
          });
        }
      } catch {
        // ignore
      }
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.address-wrap')) {
      resultsEl.classList.add('hidden');
    }
  });
}

// --- Inicializace ---
function init() {
  updateClock();
  setInterval(updateClock, 1000);

  initSearch();
  initAddressSearch();
  document.getElementById('refreshBtn').addEventListener('click', fetchBoard);

  window.addEventListener('popstate', () => {
    const route = parseStopUrl(window.location.pathname);
    if (route?.stopSlug) {
      selectStopBySearch(route.stopSlug.replace(/-/g, ' '), null, route.platformNum, false);
    }
  });

  const route = parseStopUrl(window.location.pathname);
  if (route?.stopSlug) {
    selectStopBySearch(route.stopSlug.replace(/-/g, ' '), null, route.platformNum, false);
  } else {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch {
      saved = null;
    }

    if (saved?.stopId) {
      setActiveStop(saved.stopId, saved.group || null, true);
      if (!saved.group) {
        selectStopBySearch('Karolina', saved.stopId, null, true);
      }
    } else {
      selectStopBySearch('Karolina', 'Z59578S2', '2', true);
    }
  }

  state.refreshTimer = setInterval(fetchBoard, REFRESH_INTERVAL_MS);
}

init();
