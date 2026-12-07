<?php
// Growmore CRM - 99acres Real Estate Lead Webhook Receiver
// High-Reliability Multi-Backend Ingestion Gateway (Firestore + Direct PostgreSQL + Local Archive + Supabase)

header('Content-Type: application/json; charset=UTF-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// 1. Raw Input Extraction & BOM Sanitization
$rawInput = file_get_contents('php://input');
if ($rawInput !== false && $rawInput !== '') {
    // Strip UTF-8 Byte Order Mark (BOM) if present
    $rawInput = preg_replace('/^[\xEF\xBB\xBF\xFE\xFF]+/', '', $rawInput);
}

// 2. Archive raw incoming webhook request immediately (Guarantees zero data loss)
$archiveFile = __DIR__ . '/raw_leads_archive.jsonl';
$archiveEntry = [
    'timestamp' => gmdate('Y-m-d\TH:i:s\Z'),
    'method' => $_SERVER['REQUEST_METHOD'] ?? 'UNKNOWN',
    'remote_ip' => $_SERVER['REMOTE_ADDR'] ?? '',
    'query' => $_GET ?? [],
    'raw_body' => $rawInput
];
@file_put_contents($archiveFile, json_encode($archiveEntry, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX);

// 3. Payload Parsing (JSON / Form Data / Query String)
$payload = json_decode($rawInput, true);
if (!is_array($payload)) {
    if (!empty($_POST)) {
        $payload = $_POST;
    } elseif (!empty($_GET)) {
        $payload = $_GET;
    } else {
        $payload = [];
    }
}

// Handle GET Health & Verification Ping from Browser or 99acres Portal
if ($_SERVER['REQUEST_METHOD'] === 'GET' && empty($payload['phone']) && empty($payload['name']) && empty($_GET['phone']) && empty($_GET['name'])) {
    http_response_code(200);
    echo json_encode([
        'status' => 'active',
        'portal' => '99acres',
        'service' => 'Growmore CRM 99acres Resilient Webhook Gateway',
        'timestamp' => gmdate('Y-m-d\TH:i:s\Z'),
        'backends' => [
            'raw_archive' => 'active',
            'firestore' => 'active',
            'postgresql' => class_exists('PDO') && in_array('pgsql', PDO::getAvailableDrivers()) ? 'pdo_pgsql available' : 'curl fallback',
            'supabase_rest' => 'active'
        ],
        'message' => '99acres Webhook listener is active and ready to receive real-time leads via POST.'
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    exit();
}

// Helper: Convert PHP associative array to Firestore REST API fields format
function toFirestoreFields(array $data): array {
    $fields = [];
    foreach ($data as $key => $value) {
        if ($value === null) {
            $fields[$key] = ['nullValue' => null];
        } elseif (is_bool($value)) {
            $fields[$key] = ['booleanValue' => $value];
        } elseif (is_int($value)) {
            $fields[$key] = ['integerValue' => (string)$value];
        } elseif (is_float($value)) {
            $fields[$key] = ['doubleValue' => $value];
        } elseif (is_string($value)) {
            $fields[$key] = ['stringValue' => $value];
        } elseif (is_array($value)) {
            if (empty($value)) {
                $fields[$key] = ['arrayValue' => (object)[]];
            } elseif (array_keys($value) === range(0, count($value) - 1)) {
                $arrValues = [];
                foreach ($value as $item) {
                    if (is_array($item)) {
                        $arrValues[] = ['mapValue' => ['fields' => toFirestoreFields($item)]];
                    } elseif (is_string($item)) {
                        $arrValues[] = ['stringValue' => $item];
                    } elseif (is_int($item)) {
                        $arrValues[] = ['integerValue' => (string)$item];
                    } elseif (is_bool($item)) {
                        $arrValues[] = ['booleanValue' => $item];
                    }
                }
                $fields[$key] = ['arrayValue' => ['values' => $arrValues]];
            } else {
                $fields[$key] = ['mapValue' => ['fields' => toFirestoreFields($value)]];
            }
        }
    }
    return $fields;
}

// Normalize incoming list of leads (handle both single lead object and batched array of leads)
$items = [];
if (isset($payload[0]) && is_array($payload[0])) {
    $items = $payload;
} else {
    $items = [$payload];
}

$processedLeadIds = [];
$firstLeadId = '';

foreach ($items as $item) {
    if (!is_array($item)) continue;

    $name = $item['name'] ?? $item['client_name'] ?? $item['customer_name'] ?? $item['userName'] ?? $item['lead_name'] ?? $item['User_Name'] ?? $item['BuyerName'] ?? $_GET['name'] ?? '99acres Inquirer';
    $email = $item['email'] ?? $item['user_email'] ?? $item['email_id'] ?? $item['User_Email'] ?? $item['Email'] ?? $_GET['email'] ?? '';
    
    // Notes, requirements, and extra fields sent by 99acres
    $notes = $item['notes'] ?? $item['about'] ?? $item['requirement'] ?? $item['comments'] ?? $item['remark'] ?? $item['details'] ?? $item['message'] ?? $item['query'] ?? $item['Query'] ?? $item['Remarks'] ?? '';
    $address = $item['address'] ?? $item['Address'] ?? $item['location'] ?? $item['City'] ?? $item['city'] ?? '';
    $propertyType = $item['property'] ?? $item['propertyType'] ?? $item['bhk'] ?? $item['BHK'] ?? $item['PropertyType'] ?? '1 BHK';
    $projectId = $item['projectid'] ?? $item['projectId'] ?? $item['project_id'] ?? $item['ProjectID'] ?? '';
    $propertyId = $item['propertyid'] ?? $item['propertyId'] ?? $item['property_id'] ?? $item['PropertyID'] ?? '';

    // Multi-candidate Phone Extraction: check all possible phone/mobile fields
    $candidatePhones = [
        $item['mobile'] ?? null,
        $item['contact_no'] ?? null,
        $item['contact_number'] ?? null,
        $item['phone_number'] ?? null,
        $item['phoneNumber'] ?? null,
        $item['mobile_no'] ?? null,
        $item['mobileNo'] ?? null,
        $item['mobile_number'] ?? null,
        $item['mobileNumber'] ?? null,
        $item['user_mobile'] ?? null,
        $item['userMobile'] ?? null,
        $item['user_phone'] ?? null,
        $item['userPhone'] ?? null,
        $item['sender_phone'] ?? null,
        $item['senderPhone'] ?? null,
        $item['contact'] ?? null,
        $item['Contact'] ?? null,
        $item['Mobile'] ?? null,
        $item['Phone'] ?? null,
        $item['phone'] ?? null,
        $item['lead_details']['mobile'] ?? null,
        $item['lead_details']['phone'] ?? null,
        $item['lead_details']['sender_phone'] ?? null,
        $item['lead_details']['contact_no'] ?? null,
        $item['CntctDtl']['Phone'] ?? null,
        $item['CntctDtl']['Mobile'] ?? null,
        $item['data']['mobile'] ?? null,
        $item['data']['phone'] ?? null,
        $item['data']['phone_number'] ?? null,
        $item['query_phone'] ?? null,
        $item['client_phone'] ?? null,
        $item['customer_phone'] ?? null,
        $item['customer_mobile'] ?? null,
        $item['buyer_phone'] ?? null,
        $item['buyer_mobile'] ?? null,
        $_POST['mobile'] ?? null,
        $_POST['phone'] ?? null,
        $_GET['mobile'] ?? null,
        $_GET['phone'] ?? null
    ];

    $normalizedPhone = '';
    foreach ($candidatePhones as $cand) {
        if (empty($cand)) continue;
        $clean = preg_replace('/\D/', '', (string)$cand);
        if (strlen($clean) >= 10) {
            $last10 = substr($clean, -10);
            if (preg_match('/^[6-9]\d{9}$/', $last10)) {
                $normalizedPhone = '+91 ' . substr($last10, 0, 5) . ' ' . substr($last10, 5);
                break;
            }
        }
    }

    // Fallback 1: Extract 10-digit mobile number from email (e.g. 9004360865@99acres.com)
    if (empty($normalizedPhone) && !empty($email)) {
        if (preg_match('/([6-9]\d{9})/', (string)$email, $matches)) {
            $p10 = $matches[1];
            $normalizedPhone = '+91 ' . substr($p10, 0, 5) . ' ' . substr($p10, 5);
        }
    }

    // Fallback 2: Extract 10-digit mobile number from notes/comments
    if (empty($normalizedPhone) && !empty($notes)) {
        if (preg_match('/(?:phone|mobile|contact|call|cell|wa|tel)?[:\s\-]*([6-9]\d{9})/i', (string)$notes, $matches)) {
            $p10 = $matches[1];
            $normalizedPhone = '+91 ' . substr($p10, 0, 5) . ' ' . substr($p10, 5);
        }
    }

    // Project name resolution
    $project = $item['project_name'] ?? $item['projectName'] ?? $item['property_name'] ?? $item['project'] ?? $item['prop_name'] ?? $item['propertyName'] ?? $item['ProjectName'] ?? $_GET['project'] ?? '';
    if (empty($project) || $project === 'Boisar Township') {
        if (!empty($notes) && preg_match('/(?:Sale in|Inquiry for|Project:?)\s+([^,]+)/i', (string)$notes, $matches)) {
            $project = trim($matches[1]);
        } elseif (!empty($address)) {
            $project = trim((string)$address);
        } else {
            $project = 'Boisar Township';
        }
    }

    $budget = $item['budget'] ?? $item['price'] ?? $item['Budget'] ?? $item['Price'] ?? '₹ 15 L - 25 L';
    $externalQueryId = $item['query_id'] ?? $item['lead_id'] ?? $item['queryId'] ?? $item['id'] ?? $item['LeadId'] ?? $item['QueryId'] ?? ('99a_' . round(microtime(true) * 1000));

    // Sequential Digit Code Generation (starting from 1, next number reflected on new lead)
    $seqFile = __DIR__ . '/../../../data/lead_sequence_counter.txt';
    $seqNumber = 1;
    if (file_exists($seqFile)) {
        $cur = (int)trim(@file_get_contents($seqFile));
        if ($cur > 0) $seqNumber = $cur + 1;
    } else {
        $leadsJsonFile = __DIR__ . '/../../../data/leads.json';
        if (file_exists($leadsJsonFile)) {
            $parsed = json_decode(@file_get_contents($leadsJsonFile), true);
            if (is_array($parsed)) {
                $maxS = count($parsed);
                foreach ($parsed as $pl) {
                    $sn = isset($pl['seqNumber']) ? (int)$pl['seqNumber'] : 0;
                    if ($sn > $maxS) $maxS = $sn;
                }
                $seqNumber = $maxS + 1;
            }
        }
    }
    @file_put_contents($seqFile, (string)$seqNumber . "\n", LOCK_EX);

    $leadId = (string)$seqNumber;
    $seqStr = (string)$seqNumber;
    $isoNow = gmdate('Y-m-d\TH:i:s\Z');
    $dateToday = date('Y-m-d');

    // Build comprehensive notes
    $noteParts = [];
    if (!empty($notes)) $noteParts[] = (string)$notes;
    if (!empty($address)) $noteParts[] = "Address: {$address}";
    if (!empty($projectId)) $noteParts[] = "Project ID: {$projectId}";
    if (!empty($propertyId)) $noteParts[] = "Property ID: {$propertyId}";
    $fullNotes = !empty($noteParts) ? implode(' | ', $noteParts) . " (Query ID: {$externalQueryId})" : "Registered lead via 99acres (Query ID: {$externalQueryId})";

    $city = !empty($address) ? (string)$address : 'Palghar / Boisar';

    $leadData = [
        'id' => $leadId,
        'displayId' => $seqStr,
        'displayIdCompact' => $seqStr,
        'seqNumber' => $seqNumber,
        'seqStr' => $seqStr,
        'externalQueryId' => (string)$externalQueryId,
        'name' => trim((string)$name),
        'phone' => $normalizedPhone,
        'email' => trim((string)$email),
        'city' => $city,
        'propertyType' => (string)$propertyType,
        'transactionType' => 'Buy',
        'projectInterested' => (string)$project,
        'project' => (string)$project,
        'source' => '99acres',
        'campaign' => '99acres Direct Integration',
        'budget' => (string)$budget,
        'status' => 'New Lead',
        'stage' => 'New Lead',
        'priority' => 'High',
        'createdDate' => $dateToday,
        'createdAt' => $isoNow,
        'created_time' => $isoNow,
        'assignedStaffId' => 'unassigned',
        'assignedTo' => 'Unassigned',
        'notes' => $fullNotes,
        'visitHistory' => [],
        'followUpHistory' => [],
        'changeLogs' => [
            [
                'id' => 'log_' . round(microtime(true) * 1000),
                'role' => 'System',
                'user' => '99acres Webhook Gateway',
                'action' => 'Lead Ingested',
                'details' => "Registered lead via 99acres direct webhook (Query ID: {$externalQueryId})",
                'timestamp' => date('d M Y, h:i a')
            ]
        ]
    ];

    $supabaseRow = [
        'id' => $leadId,
        'name' => $leadData['name'],
        'phone' => $leadData['phone'],
        'email' => $leadData['email'],
        'city' => $leadData['city'],
        'budget' => $leadData['budget'],
        'status' => 'New Lead',
        'stage' => 'New Lead',
        'priority' => 'High',
        'assigned_staff_id' => 'unassigned',
        'assigned_to' => 'Unassigned',
        'branch' => 'Palghar',
        'project' => $leadData['projectInterested'],
        'source' => '99acres',
        'campaign' => '99acres Direct Integration',
        'data' => $leadData,
        'created_at' => $isoNow,
        'updated_at' => $isoNow
    ];

    // ─────────────────────────────────────────────────────────────
    // BACKEND 1: FIREBASE FIRESTORE REST API (Primary Realtime Cloud)
    // ─────────────────────────────────────────────────────────────
    $firestoreStatus = 'skipped';
    try {
        $firestoreKey = 'AIzaSyBJ26Zk964inVi1AZObd4IQhphX7UAcwvE';
        $firestoreUrl = 'https://firestore.googleapis.com/v1/projects/growmore-6e6b7/databases/(default)/documents/leads/' . urlencode($leadId) . '?key=' . $firestoreKey;
        $firestorePayload = json_encode(['fields' => toFirestoreFields($leadData)]);

        $fch = curl_init($firestoreUrl);
        curl_setopt($fch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($fch, CURLOPT_CUSTOMREQUEST, 'PATCH');
        curl_setopt($fch, CURLOPT_POSTFIELDS, $firestorePayload);
        curl_setopt($fch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
        curl_setopt($fch, CURLOPT_TIMEOUT, 6);
        $fRes = curl_exec($fch);
        $fCode = curl_getinfo($fch, CURLINFO_HTTP_CODE);
        curl_close($fch);
        $firestoreStatus = 'HTTP ' . $fCode;
    } catch (Throwable $e) {
        $firestoreStatus = 'ERR: ' . $e->getMessage();
    }

    // ─────────────────────────────────────────────────────────────
    // BACKEND 2: DIRECT POSTGRESQL (Supabase Direct DB Pooler)
    // ─────────────────────────────────────────────────────────────
    $pgStatus = 'skipped';
    if (class_exists('PDO') && in_array('pgsql', PDO::getAvailableDrivers())) {
        try {
            $dsn = "pgsql:host=aws-0-ap-northeast-2.pooler.supabase.com;port=5432;dbname=postgres;sslmode=require";
            $pdo = new PDO($dsn, 'postgres.pvcymitlqoypixcskcvt', 'notyourcrm@080', [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_TIMEOUT => 5
            ]);
            $stmt = $pdo->prepare("
                INSERT INTO public.leads (
                    id, name, phone, email, city, budget, status, stage, priority,
                    assigned_staff_id, assigned_to, branch, project, source, campaign,
                    created_at, updated_at, data
                ) VALUES (
                    :id, :name, :phone, :email, :city, :budget, :status, :stage, :priority,
                    :assigned_staff_id, :assigned_to, :branch, :project, :source, :campaign,
                    :created_at, :updated_at, :data
                )
                ON CONFLICT (id) DO UPDATE SET
                    name = EXCLUDED.name,
                    phone = EXCLUDED.phone,
                    email = EXCLUDED.email,
                    city = EXCLUDED.city,
                    budget = EXCLUDED.budget,
                    project = EXCLUDED.project,
                    data = EXCLUDED.data,
                    updated_at = NOW()
            ");
            $stmt->execute([
                ':id' => $leadId,
                ':name' => $supabaseRow['name'],
                ':phone' => $supabaseRow['phone'] ?: null,
                ':email' => $supabaseRow['email'] ?: null,
                ':city' => $supabaseRow['city'] ?: null,
                ':budget' => $supabaseRow['budget'] ?: null,
                ':status' => $supabaseRow['status'],
                ':stage' => $supabaseRow['stage'],
                ':priority' => $supabaseRow['priority'],
                ':assigned_staff_id' => $supabaseRow['assigned_staff_id'],
                ':assigned_to' => $supabaseRow['assigned_to'],
                ':branch' => $supabaseRow['branch'],
                ':project' => $supabaseRow['project'],
                ':source' => $supabaseRow['source'],
                ':campaign' => $supabaseRow['campaign'],
                ':created_at' => $supabaseRow['created_at'],
                ':updated_at' => $supabaseRow['updated_at'],
                ':data' => json_encode($supabaseRow['data'])
            ]);
            $pgStatus = 'OK';
        } catch (Throwable $e) {
            $pgStatus = 'ERR: ' . $e->getMessage();
        }
    } else {
        $pgStatus = 'PDO pgsql driver not available';
    }

    // ─────────────────────────────────────────────────────────────
    // BACKEND 3: SUPABASE REST API (Attempt in case egress quota is restored)
    // ─────────────────────────────────────────────────────────────
    $supabaseStatus = 'skipped';
    try {
        $supabaseUrl = 'https://pvcymitlqoypixcskcvt.supabase.co/rest/v1/leads';
        $supabaseKey = 'sb_publishable_8Pfst7GPOTUFEqeuVYAC-w_Mg4U7w1S';

        $ch = curl_init($supabaseUrl);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode([$supabaseRow]));
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            'Content-Type: application/json',
            'apikey: ' . $supabaseKey,
            'Authorization: Bearer ' . $supabaseKey,
            'Prefer: resolution=merge-duplicates'
        ]);
        curl_setopt($ch, CURLOPT_TIMEOUT, 6);
        $res = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        $supabaseStatus = 'HTTP ' . $httpCode;
    } catch (Throwable $e) {
        $supabaseStatus = 'ERR: ' . $e->getMessage();
    }

    // ─────────────────────────────────────────────────────────────
    // BACKEND 4: LOCAL BUFFER / HOSTINGER STATIC LEADS REPO
    // ─────────────────────────────────────────────────────────────
    $localStatus = 'skipped';
    try {
        $bufferFile = __DIR__ . '/leads_buffer.json';
        $existingBuffer = [];
        if (file_exists($bufferFile)) {
            $rawBuf = @file_get_contents($bufferFile);
            $parsedBuf = json_decode($rawBuf, true);
            if (is_array($parsedBuf)) $existingBuffer = $parsedBuf;
        }
        array_unshift($existingBuffer, $leadData);
        if (count($existingBuffer) > 2000) {
            $existingBuffer = array_slice($existingBuffer, 0, 2000);
        }
        @file_put_contents($bufferFile, json_encode($existingBuffer, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), LOCK_EX);

        // Also sync to web root data/leads.json if accessible
        $webRootLeadsFile = dirname(__DIR__, 2) . '/data/leads.json';
        if (file_exists($webRootLeadsFile)) {
            $rawRoot = @file_get_contents($webRootLeadsFile);
            $parsedRoot = json_decode($rawRoot, true);
            if (is_array($parsedRoot)) {
                array_unshift($parsedRoot, $leadData);
                @file_put_contents($webRootLeadsFile, json_encode($parsedRoot, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), LOCK_EX);
            }
        }
        $localStatus = 'OK';
    } catch (Throwable $e) {
        $localStatus = 'ERR: ' . $e->getMessage();
    }

    // Comprehensive Status Logging
    $phoneForLog = !empty($normalizedPhone) ? $normalizedPhone : 'No valid 10-digit phone';
    $logEntry = date('[Y-m-d H:i:s]') . " Ingested lead {$leadId} ({$name}, {$phoneForLog}) | Project: {$project} | Firestore: {$firestoreStatus} | PG: {$pgStatus} | Supabase: {$supabaseStatus} | Local: {$localStatus}\n";
    @file_put_contents(__DIR__ . '/webhook_log.txt', $logEntry, FILE_APPEND | LOCK_EX);

    $processedLeadIds[] = $leadId;
    if (empty($firstLeadId)) $firstLeadId = $leadId;
}

// 4. Return Standard 200 Success Response Expected by 99acres Portal
http_response_code(200);
echo json_encode([
    'success' => true,
    'status' => 'SUCCESS',
    'code' => 200,
    'message' => 'Lead received and processed successfully',
    'leadId' => $firstLeadId ?: ('L-' . date('ymd') . '-' . rand(100, 999)),
    'processedCount' => count($processedLeadIds)
], JSON_UNESCAPED_SLASHES);
exit();
