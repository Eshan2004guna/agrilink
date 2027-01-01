package lk.agrilink.backend.service;

import lk.agrilink.backend.dto.*;
import lk.agrilink.backend.entity.*;
import lk.agrilink.backend.repository.*;
import lk.agrilink.backend.security.UserPrincipal;
import lk.agrilink.backend.exception.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

@Service
public class BuyerEngagementService {
    private final ProductRepository products;
    private final ProductReviewRepository reviews;
    private final ProductFavoriteRepository favorites;
    private final TradeOrderItemRepository orderItems;
    private final UserRepository users;
    private final AdminAuditService audit;
    public BuyerEngagementService(ProductRepository products,ProductReviewRepository reviews,ProductFavoriteRepository favorites,TradeOrderItemRepository orderItems,UserRepository users,AdminAuditService audit){
        this.audit=audit;
        this.products=products;this.reviews=reviews;this.favorites=favorites;this.orderItems=orderItems;this.users=users;
    }
    private User active(Authentication auth,UserRole role,boolean lock){
        if(auth==null||!(auth.getPrincipal() instanceof UserPrincipal principal))throw new ForbiddenException("Authenticated account required");
        User u=(lock?users.lockById(principal.id()):users.findById(principal.id())).orElseThrow(()->new ForbiddenException("Account no longer exists"));
        if(u.getStatus()!=UserStatus.ACTIVE||u.getRole()!=role)throw new ForbiddenException("Active "+role+" account required");
        return u;
    }
    private Product visible(UUID id,boolean lock){
        Product p=(lock?products.lockById(id):products.findById(id)).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Product not found"));
        if(!ProductService.visible(p))throw new ApiException(HttpStatus.NOT_FOUND,"Product not found");
        return p;
    }
    private Optional<TradeOrderItem> proof(UUID product,UUID buyer){
        return orderItems.findFirstByProduct_IdAndOrder_Buyer_IdAndOrder_StatusOrderByIdAsc(product,buyer,OrderStatus.DELIVERED);
    }
    private ReviewResponse response(ProductReview r){
        return new ReviewResponse(r.getId(),r.getProduct().getId(),r.getDisplayName(),r.getRating(),r.getComment(),true,r.getCreatedAt(),r.getUpdatedAt());
    }
    @Transactional(readOnly=true)
    public List<ReviewResponse> publicReviews(UUID id){
        visible(id,false);
        return reviews.findAllByProduct_IdOrderByCreatedAtDesc(id).stream().map(this::response).toList();
    }
    @Transactional(readOnly=true)
    public ReviewEligibility eligibility(Authentication auth,UUID id){
        User buyer=active(auth,UserRole.BUYER,false);
        visible(id,false);
        return new ReviewEligibility(proof(id,buyer.getId()).isPresent(),reviews.findByBuyer_IdAndProduct_Id(buyer.getId(),id).map(this::response).orElse(null));
    }
    @Transactional
    public ReviewResponse create(Authentication auth,UUID id,ReviewRequest input){
        User buyer=active(auth,UserRole.BUYER,true);
        Product product=visible(id,true);
        TradeOrderItem evidence=proof(id,buyer.getId()).orElseThrow(()->new ForbiddenException("Only buyers with a delivered purchase can review this product"));
        if(reviews.findByBuyer_IdAndProduct_Id(buyer.getId(),id).isPresent())throw new ConflictException("You already reviewed this product; edit your existing review");
        return response(reviews.saveAndFlush(new ProductReview(product,buyer,evidence,input.rating().intValueExact(),input.comment().trim())));
    }
    @Transactional
    public ReviewResponse edit(Authentication auth,UUID id,ReviewRequest input){
        User buyer=active(auth,UserRole.BUYER,true);
        visible(id,true);
        ProductReview review=reviews.findByBuyer_IdAndProduct_Id(buyer.getId(),id).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Review not found"));
        review.update(input.rating().intValueExact(),input.comment().trim());
        return response(reviews.saveAndFlush(review));
    }
    @Transactional
    public void deleteOwn(Authentication auth,UUID id){
        User buyer=active(auth,UserRole.BUYER,true);
        ProductReview review=reviews.findByBuyer_IdAndProduct_Id(buyer.getId(),id).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Review not found"));
        // Same product lock as writing, including for hidden listings.
        products.lockById(id).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Product not found"));
        reviews.delete(review);
    }
    @Transactional
    public void moderate(Authentication auth,UUID id){
        active(auth,UserRole.ADMIN,false);
        ProductReview review=reviews.findById(id).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Review not found"));
        products.lockById(review.getProduct().getId()).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Product not found"));
        reviews.delete(review);
        audit.record(auth,"PRODUCT","Removed buyer review",id,"Review removed by administrator");
    }
    @Transactional(readOnly=true)
    public List<UUID> favoriteIds(Authentication auth){
        User buyer=active(auth,UserRole.BUYER,false);
        return favorites.findAllByBuyer_IdOrderByCreatedAtDesc(buyer.getId()).stream().map(ProductFavorite::getProduct).filter(ProductService::visible).map(Product::getId).toList();
    }
    @Transactional
    public void saveFavorite(Authentication auth,UUID id){
        User buyer=active(auth,UserRole.BUYER,true);
        Product product=visible(id,true);
        if(favorites.findByBuyer_IdAndProduct_Id(buyer.getId(),id).isEmpty())favorites.saveAndFlush(new ProductFavorite(buyer,product));
    }
    @Transactional
    public void removeFavorite(Authentication auth,UUID id){
        User buyer=active(auth,UserRole.BUYER,true);
        favorites.findByBuyer_IdAndProduct_Id(buyer.getId(),id).ifPresent(favorites::delete);
    }
}
