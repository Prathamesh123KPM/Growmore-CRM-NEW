<?php
// Growmore CRM - 99acres Real Estate Lead Webhook Receiver
header('Content-Type: application/json; charset=UTF-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// GET request: Health & verification check (when opened in browser or pinged by 99acres)
// Note: If a body or lead parameters were passed (e.g. following a redirect), process as lead.
$rawInput = file_get_contents('php://input');
$payload = json_decode($rawInput, true);
if (!is_array($payload)) {
    $payload = $_POST;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET' && empty($payload['phone']) && empty($payload['name']) && empty($_GET['phone']) && empty($_GET['name'])) {
    http_response_code(200);
    echo json_encode([
        'status' => 'active',
        'portal' => '99acres',
        'service' => 'Growmore CRM 99acres Webhook Gateway',
        'timestamp' => gmdate('Y-m-d\TH:i:s\Z'),
        'message' => '99acres Webhook listener is active and ready to receive real-time leads via POST.'
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    exit();
}

// POST or GET with lead payload delivery from 99acres
if ($_SERVER['REQUEST_METHOD'] === 'POST' || !empty($payload['phone']) || !empty($payload['name']) || !empty($_GET['phone']) || !empty($_GET['name'])) {
    $name = $payload['name'] ?? $payload['client_name'] ?? $payload['customer_name'] ?? $payload['userName'] ?? $payload['lead_name'] ?? $_GET['name'] ?? '99acres Inquirer';
    $phone = $payload['phone'] ?? $payload['mobile'] ?? $payload['contact_no'] ?? $payload['contact_number'] ?? $payload['user_mobile'] ?? $_GET['phone'] ?? $_GET['mobile'] ?? '';
    $email = $payload['email'] ?? $payload['user_email'] ?? $payload['email_id'] ?? $_GET['email'] ?? '';
    
    // Notes, requirements, and extra fields sent by 99acres
    $notes = $payload['notes'] ?? $payload['about'] ?? $payload['requirement'] ?? $payload['comments'] ?? $payload['remark'] ?? $payload['details'] ?? $payload['message'] ?? $payload['query'] ?? '';
    $address = $payload['address'] ?? '';
    $propertyType = $payload['property'] ?? $payload['propertyType'] ?? $payload['bhk'] ?? '1 BHK';
    $projectId = $payload['projectid'] ?? $payload['projectId'] ?? '';
    $propertyId = $payload['propertyid'] ?? $payload['propertyId'] ?? '';

    // Project name resolution
    $project = $payload['project_name'] ?? $payload['projectName'] ?? $payload['property_name'] ?? $payload['project'] ?? $payload['prop_name'] ?? $payload['propertyName'] ?? $_GET['project'] ?? '';
    if (empty($project) || $project === 'Boisar Township') {
        if (!empty($notes) && preg_match('/(?:Sale in|Inquiry for|Project:?)\s+([^,]+)/i', (string)$notes, $matches)) {
            $project = trim($matches[1]);
        } elseif (!empty($address)) {
            $project = trim((string)$address);
        } else {
            $project = 'Boisar Township';
        }
    }

    $budget = $payload['budget'] ?? $payload['price'] ?? '₹ 15 L - 25 L';
    $externalQueryId = $payload['query_id'] ?? $payload['lead_id'] ?? $payload['queryId'] ?? $payload['id'] ?? ('99a_' . round(microtime(true) * 1000));

    // Normalize Indian phone number (+91XXXXXXXXXX)
    $cleanDigits = preg_replace('/\D/', '', (string)$phone);
    if (strlen($cleanDigits) >= 10) {
        $tenDigits = substr($cleanDigits, -10);
        $normalizedPhone = '+91' . $tenDigits;
    } else {
        $normalizedPhone = (string)$phone;
    }

    $leadId = 'L-' . rand(26000, 35000);
    $seqStr = str_pad((string)rand(1, 9999), 4, '0', STR_PAD_LEFT);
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
        'displayId' => '# ' . $seqStr,
        'displayIdCompact' => '#' . $seqStr,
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

    // Post to Supabase REST API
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
    curl_setopt($ch, CURLOPT_TIMEOUT, 10);
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    $logEntry = date('[Y-m-d H:i:s]') . " Ingested lead {$leadId} ({$name}, {$phone}) - Supabase HTTP {$httpCode}\n";
    @file_put_contents(__DIR__ . '/webhook_log.txt', $logEntry, FILE_APPEND | LOCK_EX);

    http_response_code(200);
    echo json_encode([
        'success' => true,
        'status' => 'SUCCESS',
        'code' => 200,
        'message' => 'Lead received and processed successfully',
        'leadId' => $leadId
    ]);
    exit();
}

http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);
