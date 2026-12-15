package com.staywise.web;
import com.staywise.service.SubscriptionService;
import org.springframework.web.bind.annotation.*;
import java.util.Map;
@RestController @RequestMapping("/api/webhooks")
public class WebhookController {
 private final SubscriptionService service;
 public WebhookController(SubscriptionService service){this.service=service;}
 @PostMapping("/razorpay") public Map<String,String> razorpay(@RequestBody String body,@RequestHeader(value="X-Razorpay-Signature",required=false) String signature){return service.webhook(body,signature);}
}
